using Microsoft.EntityFrameworkCore;

namespace Negosyo.Repository.Repository;

public class CustomerRepository : ICustomerRepository
{
    private readonly AppDb _dbContext;

    public CustomerRepository(AppDb dbContext)
    {
        _dbContext = dbContext;
    }

    public async Task<List<CustomerDetailsViewModel>> GetCustomersAsync(int businessId)
    {
        var result = await _dbContext.Customers
            .Where(item => item.BusinessId == businessId)
            .Select(item => new CustomerDetailsViewModel
            {
                Id = item.Id,
                BusinessId = item.BusinessId,
                Name = item.Name,
                Phone = item.Phone,
                Email = item.Email,
                Notes = item.Notes,
                Archived = item.Archived
            })
            .Take(QueryLimits.Customers + 1).ToListAsync();
        return QueryLimits.RequireComplete(result, QueryLimits.Customers);
    }

    public async Task<Customer?> FindForUpdateAsync(int businessId, int customerId)
    {
        var result = await _dbContext.Customers.SingleOrDefaultAsync(item => item.BusinessId == businessId && item.Id == customerId);
        return result;
    }

    public async Task<Customer?> FindActiveAsync(int businessId, int customerId)
    {
        var result = await _dbContext.Customers.AsNoTracking().SingleOrDefaultAsync(item => item.BusinessId == businessId && item.Id == customerId && !item.Archived);
        return result;
    }

    public async Task AddAsync(Customer customer)
    {
        await _dbContext.Customers.AddAsync(customer);
    }
}
