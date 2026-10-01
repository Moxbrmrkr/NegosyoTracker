using Microsoft.EntityFrameworkCore;

namespace Negosyo.Repository.Repository;

public class TransactionRepository : ITransactionRepository
{
    private readonly AppDb _dbContext;

    public TransactionRepository(AppDb dbContext)
    {
        _dbContext = dbContext;
    }

    public async Task<List<Entry>> GetLedgerEntriesAsync(int businessId)
    {
        var result = await _dbContext.Entries.AsNoTracking().Where(item => item.BusinessId == businessId).Take(QueryLimits.LedgerEntries + 1).ToListAsync();
        return QueryLimits.RequireComplete(result, QueryLimits.LedgerEntries);
    }

    public async Task<List<EntryViewModel>> GetEntriesAsync(int businessId)
    {
        var result = await _dbContext.Entries
            .Where(item => item.BusinessId == businessId)
            .OrderByDescending(item => item.Date).ThenByDescending(item => item.CreatedAt).ThenByDescending(item => item.Id)
            .Select(item => new EntryViewModel
            {
                Id = item.Id,
                BusinessId = item.BusinessId,
                Kind = item.Kind,
                CustomerId = item.CustomerId,
                SaleId = item.SaleId,
                Amount = item.Amount,
                Date = item.Date,
                DueDate = item.DueDate,
                Method = item.Method,
                Category = item.Category,
                Notes = item.Notes,
                CreatedAt = item.CreatedAt,
                VoidedAt = item.VoidedAt,
                VoidReason = item.VoidReason
            })
            .Take(QueryLimits.LedgerEntries + 1).ToListAsync();
        return QueryLimits.RequireComplete(result, QueryLimits.LedgerEntries);
    }

    public async Task<PageViewModel<EntryViewModel>> GetPageAsync(int businessId, int page, int pageSize)
    {
        var rows = await _dbContext.Entries.AsNoTracking()
            .Where(item => item.BusinessId == businessId)
            .OrderByDescending(item => item.Date).ThenByDescending(item => item.Id)
            .Skip((page - 1) * pageSize)
            .Select(item => new EntryViewModel
            {
                Id = item.Id,
                BusinessId = item.BusinessId,
                Kind = item.Kind,
                CustomerId = item.CustomerId,
                SaleId = item.SaleId,
                Amount = item.Amount,
                Date = item.Date,
                DueDate = item.DueDate,
                Method = item.Method,
                Category = item.Category,
                Notes = item.Notes,
                CreatedAt = item.CreatedAt,
                VoidedAt = item.VoidedAt,
                VoidReason = item.VoidReason
            })
            .Take(pageSize + 1).ToListAsync();
        return new PageViewModel<EntryViewModel>
        {
            Items = rows.Take(pageSize).ToList(),
            Page = page,
            PageSize = pageSize,
            HasMore = rows.Count > pageSize
        };
    }

    public async Task<List<Allocation>> GetLedgerAllocationsAsync(int businessId)
    {
        var result = await _dbContext.Allocations.AsNoTracking().Where(item => item.BusinessId == businessId).Take(QueryLimits.Allocations + 1).ToListAsync();
        return QueryLimits.RequireComplete(result, QueryLimits.Allocations);
    }

    public async Task<List<AllocationViewModel>> GetAllocationsAsync(int businessId)
    {
        var result = await _dbContext.Allocations
            .Where(item => item.BusinessId == businessId)
            .Select(item => new AllocationViewModel
            {
                Id = item.Id,
                BusinessId = item.BusinessId,
                PaymentId = item.PaymentId,
                DebtId = item.DebtId,
                Amount = item.Amount
            })
            .Take(QueryLimits.Allocations + 1).ToListAsync();
        return QueryLimits.RequireComplete(result, QueryLimits.Allocations);
    }

    public async Task<Entry?> FindForUpdateAsync(int businessId, int entryId)
    {
        var result = await _dbContext.Entries.SingleOrDefaultAsync(item => item.BusinessId == businessId && item.Id == entryId);
        return result;
    }

    public async Task<Submission?> FindSubmissionAsync(int businessId, string key)
    {
        var result = await _dbContext.Submissions.AsNoTracking().SingleOrDefaultAsync(item => item.BusinessId == businessId && item.Key == key);
        return result;
    }

    public async Task<List<Entry>> GetSaleDebtsAsync(int businessId, int saleId)
    {
        var result = await _dbContext.Entries.Where(item => item.BusinessId == businessId && item.SaleId == saleId && item.Kind == "Debt" && item.VoidedAt == null).ToListAsync();
        return result;
    }

    public async Task<List<Entry>> GetSaleEntriesAsync(int businessId, int saleId)
    {
        var result = await _dbContext.Entries.Where(item => item.BusinessId == businessId && item.SaleId == saleId && item.VoidedAt == null).ToListAsync();
        return result;
    }

    public async Task<bool> HasActiveCollectionsAsync(int businessId, List<int> debtIds)
    {
        var result = await _dbContext.Allocations
            .Where(allocation => allocation.BusinessId == businessId && debtIds.Contains(allocation.DebtId))
            .Join(_dbContext.Entries.Where(entry => entry.BusinessId == businessId && entry.VoidedAt == null),
                allocation => allocation.PaymentId, entry => entry.Id, (allocation, entry) => entry)
            .AnyAsync();
        return result;
    }

    public void AddEntry(Entry item)
    {
        _dbContext.Entries.Add(item);
    }

    public void AddAllocation(Allocation item)
    {
        _dbContext.Allocations.Add(item);
    }

    public void AddSubmission(Submission item)
    {
        _dbContext.Submissions.Add(item);
    }
}
