using System.Security.Claims;

namespace Negosyo.Service.Abstract;

public interface ICsvExportService
{
    Task<byte[]> GenerateAsync(int businessId, DateOnly start, DateOnly end);
}
