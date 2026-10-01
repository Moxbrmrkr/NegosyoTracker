using System.Globalization;
using System.Text;

namespace Negosyo.Service.Service;

public class CsvExportService : ICsvExportService
{
    private readonly IReportRepository _repository;

    public CsvExportService(
        IReportRepository repository)
    {
        _repository = repository;
    }

    public async Task<byte[]> GenerateAsync(
        int businessId,
        DateOnly start,
        DateOnly end)
    {
        var entries = await _repository.GetExportAsync(businessId, start, end);

        var csv = new StringBuilder(
            "Id,Date,Type,Customer,Amount,Method,Category,Notes,Status,Void reason\r\n");

        foreach (var entry in entries)
        {
            var cells = new[]
            {
                entry.Id.ToString(CultureInfo.InvariantCulture),
                entry.Date.ToString("yyyy-MM-dd"),
                entry.Kind,
                entry.CustomerName,
                entry.Amount.ToString("0.00", CultureInfo.InvariantCulture),
                entry.Method,
                entry.Category,
                entry.Notes,
                entry.VoidedAt == null ? "Active" : "Voided",
                entry.VoidReason
            };

            csv.AppendLine(string.Join(',', cells
                .Select(EscapeCell)));
        }

        return Encoding.UTF8.GetPreamble()
            .Concat(Encoding.UTF8.GetBytes(csv.ToString()))
            .ToArray();
    }

    private static string EscapeCell(string value)
    {
        var trimmed = value.TrimStart();
        var startsWithFormula = trimmed.StartsWith('=') || trimmed.StartsWith('+') ||
            trimmed.StartsWith('-') || trimmed.StartsWith('@');

        if (startsWithFormula || value.StartsWith('\t') || value.StartsWith('\r'))
        {
            value = "'" + value;
        }

        return "\"" + value.Replace("\"", "\"\"") + "\"";
    }
}
