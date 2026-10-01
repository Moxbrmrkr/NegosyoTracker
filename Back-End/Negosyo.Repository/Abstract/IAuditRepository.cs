
namespace Negosyo.Repository.Abstract;

public interface IAuditRepository
{
    Task<List<AuditViewModel>> GetRecentAsync(int businessId);
    Task<PageViewModel<AuditViewModel>> GetPageAsync(int businessId, int page, int pageSize);
    void Add(Audit audit);
}
