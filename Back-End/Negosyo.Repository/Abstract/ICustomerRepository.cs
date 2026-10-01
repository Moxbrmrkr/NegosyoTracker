
namespace Negosyo.Repository.Abstract;

public interface ICustomerRepository
{
    Task<List<CustomerDetailsViewModel>> GetCustomersAsync(int businessId);
    Task<Customer?> FindForUpdateAsync(int businessId, int customerId);
    Task<Customer?> FindActiveAsync(int businessId, int customerId);
    Task AddAsync(Customer customer);
}
