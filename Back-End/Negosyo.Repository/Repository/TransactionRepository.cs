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
        QueryLimits.RequireComplete(result, QueryLimits.LedgerEntries);
        await PopulateSaleBalancesAsync(businessId, result);
        return result;
    }

    private IQueryable<Entry> Filter(int businessId, TransactionFilterViewModel filter)
    {
        var query = _dbContext.Entries.AsNoTracking().Where(item => item.BusinessId == businessId);
        if (!string.IsNullOrEmpty(filter.Kind))
            query = query.Where(item => item.Kind == filter.Kind);
        if (filter.ExcludeDebt)
            query = query.Where(item => item.Kind != "Debt");
        if (filter.CustomerId.HasValue)
            query = query.Where(item => item.CustomerId == filter.CustomerId);
        if (filter.Status == "Active")
            query = query.Where(item => item.VoidedAt == null);
        if (filter.Status == "Voided")
            query = query.Where(item => item.VoidedAt != null);
        if (!string.IsNullOrEmpty(filter.Date))
        {
            var date = Ledger.Date(filter.Date);
            query = query.Where(item => item.Date == date);
        }
        if (!string.IsNullOrEmpty(filter.Keyword))
        {
            var keyword = filter.Keyword.ToLowerInvariant();
            var hasAmount = decimal.TryParse(filter.Keyword, System.Globalization.NumberStyles.Number,
                System.Globalization.CultureInfo.InvariantCulture, out var amount);
            query = query.Where(item => item.Notes.ToLower().Contains(keyword) || item.Category.ToLower().Contains(keyword)
                || (hasAmount && item.Amount == amount)
                || _dbContext.Customers.Any(customer => customer.BusinessId == businessId && customer.Id == item.CustomerId
                    && customer.Name.ToLower().Contains(keyword)));
        }
        return query;
    }

    private async Task PopulateSaleBalancesAsync(int businessId, List<EntryViewModel> rows)
    {
        var saleIds = rows.Where(row => row.Kind == "Sale" && row.VoidedAt == null).Select(row => row.Id).ToList();
        if (saleIds.Count == 0) return;
        var debts = _dbContext.Entries.Where(row => row.BusinessId == businessId && row.Kind == "Debt"
            && row.VoidedAt == null && row.SaleId.HasValue && saleIds.Contains(row.SaleId.Value));
        // Aggregate rounded integer cents before converting to decimal, including on SQLite.
        var debtTotals = await debts.GroupBy(row => row.SaleId!.Value)
            .Select(group => new { Id = group.Key, Cents = group.Sum(row => (long)Math.Round((double)row.Amount * 100)) })
            .ToDictionaryAsync(row => row.Id, row => row.Cents);
        var collections = await (from allocation in _dbContext.Allocations
            join debt in debts on allocation.DebtId equals debt.Id
            join payment in _dbContext.Entries on allocation.PaymentId equals payment.Id
            where allocation.BusinessId == businessId && payment.BusinessId == businessId && payment.VoidedAt == null
            group allocation by debt.SaleId!.Value into grouped
            select new { Id = grouped.Key, Cents = grouped.Sum(row => (long)Math.Round((double)row.Amount * 100)) })
            .ToDictionaryAsync(row => row.Id, row => row.Cents);
        var paidAtSale = await _dbContext.Entries.Where(row => row.BusinessId == businessId && row.Kind == "Payment"
            && row.VoidedAt == null && row.SaleId.HasValue && saleIds.Contains(row.SaleId.Value))
            .GroupBy(row => row.SaleId!.Value)
            .Select(group => new { Id = group.Key, Cents = group.Sum(row => (long)Math.Round((double)row.Amount * 100)) })
            .ToDictionaryAsync(row => row.Id, row => row.Cents);
        foreach (var row in rows.Where(row => row.Kind == "Sale"))
        {
            row.SalePaid = paidAtSale.GetValueOrDefault(row.Id) / 100m;
            row.SaleOutstanding = (debtTotals.GetValueOrDefault(row.Id) - collections.GetValueOrDefault(row.Id)) / 100m;
        }
    }

    private async Task<decimal> SumAmountsAsync(IQueryable<Entry> query)
    {
        if (_dbContext.Database.IsSqlite())
            return await query.SumAsync(item => (long)Math.Round((double)item.Amount * 100)) / 100m;
        return await query.SumAsync(item => item.Amount);
    }

    public async Task<PageViewModel<EntryViewModel>> GetPageAsync(int businessId, TransactionFilterViewModel filter)
    {
        var query = Filter(businessId, filter);
        var count = await query.LongCountAsync();
        var total = await SumAmountsAsync(query.Where(item => item.VoidedAt == null));
        var rows = await query.OrderByDescending(item => item.Date).ThenByDescending(item => item.Id)
            .Skip((filter.Page - 1) * filter.PageSize)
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
            .Take(filter.PageSize).ToListAsync();
        await PopulateSaleBalancesAsync(businessId, rows);
        return new PageViewModel<EntryViewModel>
        {
            Items = rows,
            Page = filter.Page,
            PageSize = filter.PageSize,
            TotalCount = count,
            HasMore = (long)filter.Page * filter.PageSize < count,
            ActiveTotal = total
        };
    }

    public async Task<List<EntryViewModel>> GetRecentAsync(int businessId)
    {
        var rows = await _dbContext.Entries.AsNoTracking()
            .Where(item => item.BusinessId == businessId && item.Kind != "Debt" && item.VoidedAt == null)
            .OrderByDescending(item => item.Date).ThenByDescending(item => item.Id)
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
            .Take(6).ToListAsync();
        await PopulateSaleBalancesAsync(businessId, rows);
        return rows;
    }

    public async Task<EntryViewModel?> GetDetailsAsync(int businessId, int id)
    {
        var row = await _dbContext.Entries.AsNoTracking().Where(item => item.BusinessId == businessId && item.Id == id)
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
            .SingleOrDefaultAsync();
        if (row != null) await PopulateSaleBalancesAsync(businessId, [row]);
        return row;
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
