namespace Negosyo.Domain.ViewModel;

public class DebtBalanceViewModel
{
    public int Id { get; set; }
    public int CustomerId { get; set; }
    public string Kind { get; set; } = string.Empty;
    public decimal Amount { get; set; }
    public decimal Outstanding { get; set; }
    public DateOnly Date { get; set; }
    public DateOnly? DueDate { get; set; }
    public DateTime CreatedAt { get; set; }
}

public class CustomerBalanceViewModel
{
    public int CustomerId { get; set; }
    public decimal Outstanding { get; set; }
    public decimal Overdue { get; set; }
}
