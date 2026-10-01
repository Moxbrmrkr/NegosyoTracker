namespace Negosyo.Domain.Entity;

public class Allocation
{
    public int Id { get; set; }
    public int BusinessId { get; set; }
    public int PaymentId { get; set; }
    public int DebtId { get; set; }
    public decimal Amount { get; set; }
}
