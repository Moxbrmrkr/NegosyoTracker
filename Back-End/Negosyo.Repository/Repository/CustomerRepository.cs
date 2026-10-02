using Microsoft.EntityFrameworkCore;

namespace Negosyo.Repository.Repository;

public class CustomerRepository : ICustomerRepository
{
    private readonly AppDb _dbContext;
    private readonly IBalanceRepository _balances;

    public CustomerRepository(AppDb dbContext, IBalanceRepository balances)
    {
        _dbContext = dbContext;
        _balances = balances;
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
                EmailRemindersEnabled = item.EmailRemindersEnabled,
                Notes = item.Notes,
                Archived = item.Archived
            })
            .Take(QueryLimits.Customers + 1).ToListAsync();
        return QueryLimits.RequireComplete(result, QueryLimits.Customers);
    }

    public async Task<PageViewModel<CustomerDetailsViewModel>> GetPageAsync(int businessId, int page, int pageSize, string keyword, string status)
    {
        var balances = (await _balances.GetCustomerBalancesAsync(businessId, Ledger.Today)).ToDictionary(item => item.CustomerId);
        var query = _dbContext.Customers.AsNoTracking().Where(item => item.BusinessId == businessId);
        query = status == "Archived" ? query.Where(item => item.Archived) : query.Where(item => !item.Archived);
        if (keyword.Length > 0)
            query = query.Where(item => item.Name.ToLower().Contains(keyword.ToLower()));
        var unpaidIds = balances.Values.Where(item => item.Outstanding > 0).Select(item => item.CustomerId).ToList();
        var overdueIds = balances.Values.Where(item => item.Overdue > 0).Select(item => item.CustomerId).ToList();
        if (status == "Unpaid")
            query = query.Where(item => unpaidIds.Contains(item.Id));
        if (status == "Paid")
            query = query.Where(item => !unpaidIds.Contains(item.Id));
        if (status == "Overdue")
            query = query.Where(item => overdueIds.Contains(item.Id));
        var count = await query.LongCountAsync();
        var rows = await query.OrderBy(item => item.Name).ThenBy(item => item.Id)
            .Skip((page - 1) * pageSize).Take(pageSize)
            .Select(item => new CustomerDetailsViewModel
            {
                Id = item.Id,
                BusinessId = item.BusinessId,
                Name = item.Name,
                Phone = item.Phone,
                Email = item.Email,
                EmailRemindersEnabled = item.EmailRemindersEnabled,
                Notes = item.Notes,
                Archived = item.Archived
            }).ToListAsync();
        foreach (var row in rows)
        {
            row.Outstanding = balances.GetValueOrDefault(row.Id)?.Outstanding ?? 0;
            row.Overdue = balances.GetValueOrDefault(row.Id)?.Overdue ?? 0;
        }
        return new PageViewModel<CustomerDetailsViewModel>
        {
            Items = rows,
            Page = page,
            PageSize = pageSize,
            TotalCount = count,
            HasMore = (long)page * pageSize < count
        };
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
