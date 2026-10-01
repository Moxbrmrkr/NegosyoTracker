using System.Security.Claims;

namespace Negosyo.Service.Abstract;

public interface ICustomerService
{
    Task<CustomerCreatedViewModel> CreateAsync(CustomerViewModel request, ClaimsPrincipal principal);
    Task UpdateAsync(int id, CustomerViewModel request, ClaimsPrincipal principal);
}
