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
