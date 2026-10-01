namespace Negosyo.Domain.ViewModel;

public class TransactionExportViewModel
{
    public int Id { get; set; }
    public DateOnly Date { get; set; }
    public string Kind { get; set; } = string.Empty;
    public string CustomerName { get; set; } = string.Empty;
    public decimal Amount { get; set; }
    public string Method { get; set; } = string.Empty;
    public string Category { get; set; } = string.Empty;
    public string Notes { get; set; } = string.Empty;
    public DateTime? VoidedAt { get; set; }
    public string VoidReason { get; set; } = string.Empty;
}
