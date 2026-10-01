using Microsoft.EntityFrameworkCore;

namespace Negosyo.Repository.Repository;

public class ReportRepository : IReportRepository
{
    private readonly AppDb _dbContext;

    public ReportRepository(AppDb dbContext)
    {
        _dbContext = dbContext;
    }

    public async Task<List<TransactionExportViewModel>> GetExportAsync(int businessId, DateOnly start, DateOnly end)
    {
        var result = await (
            from entry in _dbContext.Entries
            where entry.BusinessId == businessId && entry.Date >= start && entry.Date <= end
            join customer in _dbContext.Customers.Where(item => item.BusinessId == businessId)
                on entry.CustomerId equals customer.Id into customers
            from customer in customers.DefaultIfEmpty()
            orderby entry.Date, entry.Id
            select new TransactionExportViewModel
            {
                Id = entry.Id,
                Date = entry.Date,
                Kind = entry.Kind,
                CustomerName = customer == null ? "" : customer.Name,
                Amount = entry.Amount,
                Method = entry.Method,
                Category = entry.Category,
                Notes = entry.Notes,
                VoidedAt = entry.VoidedAt,
                VoidReason = entry.VoidReason
            }).Take(QueryLimits.ExportRows + 1).ToListAsync();
        return QueryLimits.RequireComplete(result, QueryLimits.ExportRows);
    }
}
