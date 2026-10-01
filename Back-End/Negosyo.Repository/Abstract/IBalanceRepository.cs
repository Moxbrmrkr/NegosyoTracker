namespace Negosyo.Repository.Abstract;

public interface IBalanceRepository
{
    Task<List<CustomerBalanceViewModel>> GetCustomerBalancesAsync(int businessId, DateOnly asOf);
    Task<decimal> GetCustomerBalanceAsync(int businessId, int customerId);
    Task<List<DailyReportViewModel>> GetDailyTotalsAsync(int businessId, DateOnly start, DateOnly end);
    Task<PageViewModel<DebtBalanceViewModel>> GetDebtPageAsync(int businessId, int customerId, int page, int pageSize, bool unpaidOnly, DateOnly cutoff, int? debtId);
    Task<List<DebtBalanceViewModel>> GetPayableDebtsAsync(int businessId, int customerId, DateOnly cutoff, int? debtId);
}
