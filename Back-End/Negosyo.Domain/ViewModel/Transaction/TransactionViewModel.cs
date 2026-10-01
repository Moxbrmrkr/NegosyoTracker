using System.ComponentModel.DataAnnotations;
namespace Negosyo.Domain.ViewModel;

public class TransactionViewModel
{
    [Required]
    public string Kind { get; set; } = string.Empty;

    public decimal Amount { get; set; }

    [Required]
    public string Date { get; set; } = string.Empty;

    [System.ComponentModel.DataAnnotations.Range(1, int.MaxValue)]
    public int? CustomerId { get; set; }

    public string? DueDate { get; set; }

    public decimal PaidNow { get; set; } = 0;

    public string Method { get; set; } = "Cash";

    public string Category { get; set; } = "";

    public string Notes { get; set; } = "";

    [System.ComponentModel.DataAnnotations.Range(1, int.MaxValue)]
    public int? DebtId { get; set; }
}
