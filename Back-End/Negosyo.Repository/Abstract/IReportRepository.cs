
namespace Negosyo.Repository.Abstract;

public interface IReportRepository
{
    Task<List<TransactionExportViewModel>> GetExportAsync(int businessId, DateOnly start, DateOnly end);
}
