
namespace Negosyo.Repository.Abstract;

public interface IAuditRepository
{
    Task<List<AuditViewModel>> GetRecentAsync(int businessId);
    void Add(Audit audit);
}
