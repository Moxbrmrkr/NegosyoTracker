using System.Security.Claims;

namespace Negosyo.Service.Abstract;

public interface IReportService
{
    Task<ReportViewModel> GetAsync(string from, string to, ClaimsPrincipal principal);
    Task<byte[]> ExportAsync(string from, string to, ClaimsPrincipal principal);
}
