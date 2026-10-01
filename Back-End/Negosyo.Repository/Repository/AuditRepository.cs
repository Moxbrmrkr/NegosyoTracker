using Microsoft.EntityFrameworkCore;

namespace Negosyo.Repository.Repository;

public class AuditRepository : IAuditRepository
{
    private readonly AppDb _dbContext;

    public AuditRepository(AppDb dbContext)
    {
        _dbContext = dbContext;
    }

    public async Task<List<AuditViewModel>> GetRecentAsync(int businessId)
    {
        var result = await _dbContext.Audits
            .Where(item => item.BusinessId == businessId)
            .OrderByDescending(item => item.At).ThenByDescending(item => item.Id)
            .Take(300)
            .Select(item => new AuditViewModel
            {
                Id = item.Id,
                BusinessId = item.BusinessId,
                OwnerId = item.OwnerId,
                Action = item.Action,
                TargetId = item.TargetId,
                Details = item.Details,
                At = item.At
            })
            .ToListAsync();
        return result;
    }

    public async Task<PageViewModel<AuditViewModel>> GetPageAsync(int businessId, int page, int pageSize)
    {
        var query = _dbContext.Audits.AsNoTracking().Where(item => item.BusinessId == businessId);
        var count = await query.LongCountAsync();
        var rows = await query.OrderByDescending(item => item.At).ThenByDescending(item => item.Id)
            .Skip((page - 1) * pageSize).Take(pageSize)
            .Select(item => new AuditViewModel
            {
                Id = item.Id,
                BusinessId = item.BusinessId,
                OwnerId = item.OwnerId,
                Action = item.Action,
                TargetId = item.TargetId,
                Details = item.Details,
                At = item.At
            })
            .ToListAsync();
        return new PageViewModel<AuditViewModel>
        {
            Items = rows,
            Page = page,
            PageSize = pageSize,
            TotalCount = count,
            HasMore = (long)page * pageSize < count
        };
    }

    public void Add(Audit audit)
    {
        _dbContext.Audits.Add(audit);
    }
}
