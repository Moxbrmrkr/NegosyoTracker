
namespace Negosyo.Repository.Abstract;

public interface ICustomerRepository
{
    Task<List<CustomerDetailsViewModel>> GetCustomersAsync(int businessId);
    Task<PageViewModel<CustomerDetailsViewModel>> GetPageAsync(int businessId, int page, int pageSize, string keyword, string status);
    Task<Customer?> FindForUpdateAsync(int businessId, int customerId);
    Task<Customer?> FindActiveAsync(int businessId, int customerId);
    Task AddAsync(Customer customer);
}
