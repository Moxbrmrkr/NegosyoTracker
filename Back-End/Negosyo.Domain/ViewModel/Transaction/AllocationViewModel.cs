namespace Negosyo.Domain.ViewModel;

public class AllocationViewModel
{
    public int Id { get; set; }
    public int BusinessId { get; set; }
    public int PaymentId { get; set; }
    public int DebtId { get; set; }
    public decimal Amount { get; set; }
}
