using System.Security.Claims;

namespace Negosyo.Service.Abstract;

public interface ICustomerService
{
    Task<PageViewModel<CustomerDetailsViewModel>> GetPageAsync(int page, int pageSize, string? keyword, string status, ClaimsPrincipal principal);
    Task<PageViewModel<DebtBalanceViewModel>> GetDebtPageAsync(int id, int page, int pageSize, string status, string? date, int? debtId, ClaimsPrincipal principal);
    Task<CustomerCreatedViewModel> CreateAsync(CustomerViewModel request, ClaimsPrincipal principal);
    Task UpdateAsync(int id, CustomerViewModel request, ClaimsPrincipal principal);
}
