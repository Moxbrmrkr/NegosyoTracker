
namespace Negosyo.Repository.Abstract;

public interface IBusinessRepository
{
    Task<BusinessDetailsViewModel?> GetDetailsAsync(int businessId);
    Task<Business?> FindForUpdateAsync(int businessId);
    Task AddAsync(Business business);
}
