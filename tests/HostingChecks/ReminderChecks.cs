using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Negosyo.Domain.Entity;
using Negosyo.Domain.Rules;
using Negosyo.Repository.Data;
using Negosyo.Repository.Repository;
using Negosyo.Service.Abstract;
using Negosyo.Service.Service;

public static class ReminderChecks
{
    public static async Task Run(Action<bool, string> check)
    {
        var options = new DbContextOptionsBuilder<AppDb>().UseSqlite("Data Source=:memory:").Options;
        await using var db = new AppDb(options);
        await db.Database.OpenConnectionAsync();
        await db.Database.EnsureCreatedAsync();
        var business = new Business { Name = "Reminder checks" };
        db.Businesses.Add(business);
        await db.SaveChangesAsync();
        var customer = new Customer
        {
            BusinessId = business.Id, Name = "Fictional recipient", Email = "recipient@example.test",
            EmailRemindersEnabled = true
        };
        db.Customers.Add(customer);
        await db.SaveChangesAsync();
        db.Entries.Add(new Entry
        {
            BusinessId = business.Id, CustomerId = customer.Id, Kind = "Opening", Amount = 20,
            Date = Ledger.Today, DueDate = Ledger.Today
        });
        await db.SaveChangesAsync();
        var repository = new ReminderRepository(db);
        var candidate = (await repository.GetCandidatesAsync(Ledger.Today, 10)).Single();
        customer.EmailRemindersEnabled = false;
        await db.SaveChangesAsync();
        check(await repository.TryClaimAsync(candidate, Ledger.Today) == null && await db.EmailReminders.CountAsync() == 0,
            "Reminder claim rechecks consent before recording an attempt");
        customer.EmailRemindersEnabled = true;
        await db.SaveChangesAsync();
        var failingMail = new ReminderTestMail();
        var service = new DueReminderService(repository, failingMail, NullLogger<DueReminderService>.Instance);
        var result = await service.RunAsync();
        check(result.Uncertain == 1 && result.Sent == 0 && (await db.EmailReminders.SingleAsync()).Status == "Uncertain",
            "Ambiguous mail failures remain durable and flagged for review");
        await service.RunAsync();
        check(failingMail.Attempts == 1, "An ambiguous delivery is not retried automatically");

        db.Entries.Add(new Entry
        {
            BusinessId = business.Id, CustomerId = customer.Id, Kind = "Opening", Amount = 30,
            Date = Ledger.Today, DueDate = Ledger.Today.AddDays(3)
        });
        await db.SaveChangesAsync();
        candidate = (await repository.GetCandidatesAsync(Ledger.Today, 10)).Single();
        var claim = await repository.TryClaimAsync(candidate, Ledger.Today);
        check(claim != null && await repository.TryClaimAsync(candidate, Ledger.Today) == null,
            "A committed Sending claim excludes repeat attempts even before delivery completion");
        check(await repository.GetCandidatesAsync(Ledger.Today.AddDays(1), 10) is { Count: 0 },
            "Missed reminder days are not sent as stale reminders on a later date");
        await using var restarted = new AppDb(new DbContextOptionsBuilder<AppDb>()
            .UseSqlite(db.Database.GetDbConnection()).Options);
        check((await new ReminderRepository(restarted).GetCandidatesAsync(Ledger.Today, 10)).Count == 0,
            "A new repository context retains completed and unfinished reminder claims");
        await OverdueChecks(check);
    }

    private static async Task OverdueChecks(Action<bool, string> check)
    {
        var today = Ledger.Today;
        await using var db = new AppDb(new DbContextOptionsBuilder<AppDb>().UseSqlite("Data Source=:memory:").Options);
        await db.Database.OpenConnectionAsync();
        await db.Database.EnsureCreatedAsync();
        var business = new Business { Name = "Overdue checks" };
        db.Businesses.Add(business);
        await db.SaveChangesAsync();
        var customer = new Customer { BusinessId = business.Id, Name = "Fictional overdue customer",
            Email = "overdue@example.test", EmailRemindersEnabled = true };
        db.Customers.Add(customer);
        await db.SaveChangesAsync();
        for (var days = 1; days <= 35; days++)
            db.Entries.Add(new Entry { BusinessId = business.Id, CustomerId = customer.Id,
                Kind = days == 14 ? "Loan" : "Opening", Amount = 10, Date = today.AddDays(-40), DueDate = today.AddDays(-days) });
        var extra = new Entry { BusinessId = business.Id, CustomerId = customer.Id, Kind = "Debt", Amount = 20,
            Date = today.AddDays(-40), DueDate = today.AddDays(-3) };
        var payment = new Entry { BusinessId = business.Id, CustomerId = customer.Id, Kind = "Payment", Amount = 5, Date = today };
        db.Entries.AddRange(extra, payment);
        await db.SaveChangesAsync();
        db.Allocations.Add(new Allocation { BusinessId = business.Id, DebtId = extra.Id, PaymentId = payment.Id, Amount = 5 });
        await db.SaveChangesAsync();
        var repository = new ReminderRepository(db);
        var candidates = await repository.GetCandidatesAsync(today, 100);
        check(candidates.Select(row => -row.DaysBeforeDue).Order().SequenceEqual(new[] { 3, 7, 14, 21, 28, 35 }),
            "Overdue reminders run only on days 3, 7 and weekly thereafter, including cash loans");
        var thirdDay = candidates.Single(row => row.DaysBeforeDue == -3);
        check(thirdDay.BalanceCents == 2500, "Overdue balances group debts by due date and deduct partial payments exactly");
        var template = DueReminderEmail.Create(thirdDay);
        check(template.Subject.Contains("3 days overdue") && template.Text.Contains("PHP 25.00")
            && template.Html.Contains("3 days overdue") && template.Text.Contains("Due date:"),
            "Overdue email subject and both bodies show overdue timing, remaining balance and original due date");
        var claim = await repository.TryClaimAsync(thirdDay, today);
        check(claim != null && await repository.TryClaimAsync(thirdDay, today) == null,
            "Repeated overdue runs cannot claim the same milestone twice");
        await repository.CompleteAsync(claim!.Value.Id, true);
        var nextWeek = (await repository.GetCandidatesAsync(today.AddDays(4), 100))
            .Single(row => row.DueDate == thirdDay.DueDate);
        check(nextWeek.DaysBeforeDue == -7, "A completed day-3 reminder permits the next day-7 milestone");
        var loan = await db.Entries.SingleAsync(row => row.Kind == "Loan");
        var paidCandidate = candidates.Single(row => row.DaysBeforeDue == -14);
        var fullPayment = new Entry { BusinessId = business.Id, CustomerId = customer.Id, Kind = "Payment", Amount = 10, Date = today };
        db.Entries.Add(fullPayment);
        await db.SaveChangesAsync();
        db.Allocations.Add(new Allocation { BusinessId = business.Id, DebtId = loan.Id, PaymentId = fullPayment.Id, Amount = 10 });
        await db.SaveChangesAsync();
        check(await repository.TryClaimAsync(paidCandidate, today) == null,
            "A payment recorded after selection stops the overdue reminder before claiming");
        loan.VoidedAt = DateTime.UtcNow;
        await db.SaveChangesAsync();
        check(!(await repository.GetCandidatesAsync(today.AddDays(7), 100)).Any(row => row.DueDate == loan.DueDate),
            "Voided balances do not receive future overdue reminders");
        customer.Archived = true;
        await db.SaveChangesAsync();
        check((await repository.GetCandidatesAsync(today, 100)).Count == 0, "Archived customers receive no overdue reminders");
        customer.Archived = false;
        customer.EmailRemindersEnabled = false;
        await db.SaveChangesAsync();
        check(await repository.TryClaimAsync(candidates.Single(row => row.DaysBeforeDue == -7), today) == null,
            "Turning off reminders stops overdue delivery even after selection");
    }

    private sealed class ReminderTestMail : IMailService
    {
        public int Attempts { get; private set; }
        public bool Available => true;
        public Task Send(string email, string subject, string body, string? htmlBody = null)
        {
            Attempts++;
            throw new HttpRequestException("Simulated provider timeout after possible acceptance");
        }
        public string Link(string action, string email, string token) => throw new NotSupportedException();
    }
}
