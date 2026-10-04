using System.Security.Claims;
using Microsoft.AspNetCore.Identity;

namespace Negosyo.Service.Service;

public class ReportService : IReportService
{
    private readonly IBalanceRepository _repository;
    private readonly UserManager<Owner> _users;
    private readonly ICsvExportService _export;
    private readonly IUnitOfWork _unitOfWork;

    public ReportService(
        IBalanceRepository repository,
        UserManager<Owner> users,
        ICsvExportService export,
        IUnitOfWork unitOfWork)
    {
        _repository = repository;
        _users = users;
        _export = export;
        _unitOfWork = unitOfWork;
    }

    public async Task<ReportViewModel> GetAsync(string from, string to, ClaimsPrincipal principal)
    {
        var owner = await CurrentOwner.GetAsync(principal, _users);
        InputRules.ReportRange(from, to);
        var start = Ledger.Date(from);
        var end = Ledger.Date(to);
        if (end < start)
            throw new RuleException("End date must follow start date.");
        ValidateRange(start, end);
        using var snapshot = await _unitOfWork.BeginReadTransactionAsync();
        return await GenerateAsync(owner.BusinessId, start, end);
    }

    public async Task<byte[]> ExportAsync(string from, string to, ClaimsPrincipal principal)
    {
        var owner = await CurrentOwner.GetAsync(principal, _users);
        InputRules.ReportRange(from, to);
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
        var activity = await _repository.GetDailyTotalsAsync(businessId, start, end);
        var balances = await _repository.GetCustomerBalancesAsync(businessId, end);
        var byDay = activity.ToDictionary(item => item.Date);
        var sales = activity.Sum(item => item.Sales);
        var received = activity.Sum(item => item.Received);
        var expenses = activity.Sum(item => item.Expenses);
        var outstanding = balances.Sum(item => item.Outstanding);
        var overdue = balances.Sum(item => item.Overdue);
        var days = Enumerable.Range(0, end.DayNumber - start.DayNumber + 1)
            .Select(offset =>
            {
                var date = start.AddDays(offset);
                return byDay.GetValueOrDefault(date) ?? new DailyReportViewModel { Date = date };
            });

        return new ReportViewModel
        {
            Sales = sales,
            SalesReceived = activity.Sum(item => item.SalesReceived),
            Collections = activity.Sum(item => item.Collections),
            LoansGiven = activity.Sum(item => item.LoansGiven),
            Received = received,
            Expenses = expenses,
            NetCash = received - expenses - activity.Sum(item => item.LoansGiven),
            Outstanding = outstanding,
            Overdue = overdue,
            Days = days
        };
    }
}
