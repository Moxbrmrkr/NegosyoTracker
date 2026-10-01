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
            .OrderByDescending(item => item.At)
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

    public void Add(Audit audit)
    {
        _dbContext.Audits.Add(audit);
    }
}
