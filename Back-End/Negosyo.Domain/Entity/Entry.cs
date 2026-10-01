namespace Negosyo.Domain.Entity;

public class Entry
{
    public int Id { get; set; }
    public int BusinessId { get; set; }
    public string Kind { get; set; } = "";
    public int? CustomerId { get; set; }
    public int? SaleId { get; set; }
    public decimal Amount { get; set; }
    public DateOnly Date { get; set; }
    public DateOnly? DueDate { get; set; }
    public string Method { get; set; } = "";
    public string Category { get; set; } = "";
    public string Notes { get; set; } = "";
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? VoidedAt { get; set; }
    public string VoidReason { get; set; } = "";
}
