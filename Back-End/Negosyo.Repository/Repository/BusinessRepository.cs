using Microsoft.EntityFrameworkCore;

namespace Negosyo.Repository.Repository;

public class BusinessRepository : IBusinessRepository
{
    private readonly AppDb _dbContext;

    public BusinessRepository(AppDb dbContext)
    {
        _dbContext = dbContext;
    }

    public async Task<BusinessDetailsViewModel?> GetDetailsAsync(int businessId)
    {
        var result = await _dbContext.Businesses
            .Where(item => item.Id == businessId)
            .Select(item => new BusinessDetailsViewModel
            {
                Id = item.Id,
                Name = item.Name,
                OwnerName = item.OwnerName,
                Categories = item.Categories
            })
            .SingleOrDefaultAsync();
        return result;
    }

    public async Task<Business?> FindForUpdateAsync(int businessId)
    {
        var result = await _dbContext.Businesses.SingleOrDefaultAsync(item => item.Id == businessId);
        return result;
    }

    public async Task AddAsync(Business business)
    {
        await _dbContext.Businesses.AddAsync(business);
    }
}
