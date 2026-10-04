using Microsoft.EntityFrameworkCore;
using Negosyo.Repository.Data;

namespace Negosyo.Repository.Repository;

public class ReminderRepository(AppDb db) : IReminderRepository
{
    private IQueryable<DueReminderViewModel> Candidates(DateOnly today)
    {
        var integerType = db.Database.IsSqlite() ? "INTEGER" : "SIGNED";
        var daysLate = db.Database.IsSqlite()
            ? "CAST(julianday({0}) - julianday(d.DueDate) AS INTEGER)"
            : "DATEDIFF({0}, d.DueDate)";
        // Negative DaysBeforeDue values identify overdue milestones in the existing unique index.
        // Aggregate exact cents by customer and due date, rather than emailing once per debt.
        var sql = $$"""
            SELECT b.Id AS BusinessId, c.Id AS CustomerId, b.Name AS BusinessName,
                   c.Name AS CustomerName, c.Email, d.DueDate,
                   -({{daysLate}}) AS DaysBeforeDue,
                   CAST(SUM(CAST(ROUND(d.Amount * 100, 0) AS {{integerType}}) - COALESCE(paid.PaidCents, 0)) AS {{integerType}}) AS BalanceCents
            FROM tb_entries d
            JOIN tb_customers c ON c.Id = d.CustomerId AND c.BusinessId = d.BusinessId
            JOIN tb_businesses b ON b.Id = d.BusinessId
            LEFT JOIN (
                SELECT a.BusinessId, a.DebtId,
                       CAST(SUM(CAST(ROUND(a.Amount * 100, 0) AS {{integerType}})) AS {{integerType}}) AS PaidCents
                FROM tb_allocations a
                JOIN tb_entries p ON p.Id = a.PaymentId AND p.BusinessId = a.BusinessId
                WHERE p.VoidedAt IS NULL AND p.Date <= {0}
                GROUP BY a.BusinessId, a.DebtId
            ) paid ON paid.BusinessId = d.BusinessId AND paid.DebtId = d.Id
            LEFT JOIN tb_email_reminders r ON r.BusinessId = d.BusinessId AND r.CustomerId = d.CustomerId
                AND r.DueDate = d.DueDate AND r.DaysBeforeDue = -({{daysLate}})
            WHERE c.EmailRemindersEnabled = 1 AND c.Archived = 0 AND c.Email <> ''
                AND d.Kind IN ('Debt', 'Opening', 'Loan') AND d.VoidedAt IS NULL AND d.Date <= {0}
                AND (d.DueDate = {0} OR d.DueDate = {1}
                     OR {{daysLate}} = 3 OR ({{daysLate}} >= 7 AND {{daysLate}} % 7 = 0)) AND r.Id IS NULL
                AND CAST(ROUND(d.Amount * 100, 0) AS {{integerType}}) - COALESCE(paid.PaidCents, 0) > 0
            GROUP BY b.Id, c.Id, b.Name, c.Name, c.Email, d.DueDate
            """;
        return db.Database.SqlQueryRaw<DueReminderViewModel>(sql,
            today.ToString("yyyy-MM-dd"), today.AddDays(3).ToString("yyyy-MM-dd"));
    }

    public Task<List<DueReminderViewModel>> GetCandidatesAsync(DateOnly today, int limit) =>
        Candidates(today).OrderBy(row => row.DueDate).ThenBy(row => row.BusinessId).ThenBy(row => row.CustomerId)
            .Take(limit).ToListAsync();

    public async Task<(int Id, DueReminderViewModel Reminder)?> TryClaimAsync(DueReminderViewModel candidate, DateOnly today)
    {
        using var tx = await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable);
        await BusinessWriteLock.AcquireAsync(db, candidate.BusinessId);
        // Recheck consent, address, due date, active payments and previous claims under the business lock.
        var current = await Candidates(today).SingleOrDefaultAsync(row => row.BusinessId == candidate.BusinessId
            && row.CustomerId == candidate.CustomerId && row.DueDate == candidate.DueDate);
        if (current == null)
            return null;
        var record = new EmailReminder
        {
            BusinessId = current.BusinessId, CustomerId = current.CustomerId,
            DueDate = current.DueDate, DaysBeforeDue = current.DaysBeforeDue
        };
        db.EmailReminders.Add(record);
        await db.SaveChangesAsync();
        await tx.CommitAsync();
        return (record.Id, current);
    }

    public async Task CompleteAsync(int id, bool accepted)
    {
        var record = await db.EmailReminders.SingleAsync(row => row.Id == id);
        record.Status = accepted ? "Sent" : "Uncertain";
        record.SentAt = accepted ? DateTime.UtcNow : null;
        await db.SaveChangesAsync();
    }
}
