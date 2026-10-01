using System.Security.Claims;
using Microsoft.AspNetCore.Identity;

namespace Negosyo.Service.Service;

public class ReportService : IReportService
{
    private readonly ITransactionRepository _repository;
    private readonly UserManager<Owner> _users;
    private readonly ICsvExportService _export;

    public ReportService(
        ITransactionRepository repository,
        UserManager<Owner> users,
        ICsvExportService export)
    {
        _repository = repository;
        _users = users;
        _export = export;
    }

    public async Task<ReportViewModel> GetAsync(string from, string to, ClaimsPrincipal principal)
    {
        var owner = await CurrentOwner.GetAsync(principal, _users);
        var start = Ledger.Date(from);
        var end = Ledger.Date(to);
        if (end < start)
            throw new RuleException("End date must follow start date.");
        ValidateRange(start, end);
        return await GenerateAsync(owner.BusinessId, start, end);
    }

    public async Task<byte[]> ExportAsync(string from, string to, ClaimsPrincipal principal)
    {
        var owner = await CurrentOwner.GetAsync(principal, _users);
        var start = Ledger.Date(from);
        var end = Ledger.Date(to);
        if (end < start)
            throw new RuleException("Invalid date range.");
        ValidateRange(start, end);
        return await _export.GenerateAsync(owner.BusinessId, start, end);
    }

    private static void ValidateRange(DateOnly start, DateOnly end)
    {
        if (end.DayNumber - start.DayNumber + 1 > QueryLimits.ReportDays)
            throw new RuleException("Choose a date range of 366 days or fewer.");
    }

    private async Task<ReportViewModel> GenerateAsync(
        int businessId,
        DateOnly start,
        DateOnly end)
    {
        var entries = await _repository.GetLedgerEntriesAsync(businessId);

        var allocations = await _repository.GetLedgerAllocationsAsync(businessId);

        var activity = entries
            .Where(entry => entry.VoidedAt == null && entry.Date >= start && entry.Date <= end)
            .ToList();

        var debts = entries
            .Where(entry => entry.VoidedAt == null && entry.Date <= end)
            .Where(entry => entry.Kind == "Debt" || entry.Kind == "Opening")
            .ToList();

        var sales = activity
            .Where(entry => entry.Kind == "Sale").Sum(entry => entry.Amount);
        var received = activity
            .Where(entry => entry.Kind == "Payment").Sum(entry => entry.Amount);
        var expenses = activity
            .Where(entry => entry.Kind == "Expense").Sum(entry => entry.Amount);
        var paidByDebt = Ledger.AllocatedAmounts(entries, allocations, end);
        decimal Balance(Entry debt) => Ledger.Balance(debt, paidByDebt);
        var outstanding = debts.Sum(Balance);

        var overdue = debts
            .Where(debt => debt.DueDate < end)
            .Sum(Balance);

        var activityByDay = activity.ToLookup(entry => entry.Date);
        var days = Enumerable.Range(0, end.DayNumber - start.DayNumber + 1)
            .Select(offset =>
            {
                var date = start.AddDays(offset);
                var dayEntries = activityByDay[date];

                return new DailyReportViewModel
                {
                    Date = date,
                    Sales = dayEntries
                        .Where(entry => entry.Kind == "Sale").Sum(entry => entry.Amount),
                    Received = dayEntries
                        .Where(entry => entry.Kind == "Payment").Sum(entry => entry.Amount),
                    Expenses = dayEntries
                        .Where(entry => entry.Kind == "Expense").Sum(entry => entry.Amount)
                };
            });

        return new ReportViewModel
        {
            Sales = sales,
            Received = received,
            Expenses = expenses,
            NetCash = received - expenses,
            Outstanding = outstanding,
            Overdue = overdue,
            Days = days
        };
    }
}
