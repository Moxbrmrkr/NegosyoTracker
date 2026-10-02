namespace Negosyo.Domain.ViewModel;

public class EntryViewModel
{
    public int Id { get; set; }
    public int BusinessId { get; set; }
    public string Kind { get; set; } = string.Empty;
    public int? CustomerId { get; set; }
    public int? SaleId { get; set; }
    public decimal Amount { get; set; }
    public decimal SalePaid { get; set; }
    public decimal SaleOutstanding { get; set; }
    public DateOnly Date { get; set; }
    public DateOnly? DueDate { get; set; }
    public string Method { get; set; } = string.Empty;
    public string Category { get; set; } = string.Empty;
    public string Notes { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; }
    public DateTime? VoidedAt { get; set; }
    public string VoidReason { get; set; } = string.Empty;
}
