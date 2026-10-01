using System.Security.Claims;

namespace Negosyo.Service.Abstract;

public interface IBusinessService
{
    Task<BusinessStateViewModel> GetStateAsync(ClaimsPrincipal principal);
    Task UpdateAsync(BusinessViewModel request, ClaimsPrincipal principal);
}
