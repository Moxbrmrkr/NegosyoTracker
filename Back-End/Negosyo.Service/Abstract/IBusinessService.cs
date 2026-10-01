using System.Security.Claims;

namespace Negosyo.Service.Abstract;

public interface IBusinessService
{
    Task<BusinessOverviewViewModel> GetOverviewAsync(ClaimsPrincipal principal);
    Task<PageViewModel<AuditViewModel>> GetAuditPageAsync(int page, int pageSize, ClaimsPrincipal principal);
    Task<BusinessStateViewModel> GetStateAsync(ClaimsPrincipal principal);
    Task UpdateAsync(BusinessViewModel request, ClaimsPrincipal principal);
}
