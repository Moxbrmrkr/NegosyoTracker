namespace Negosyo.Domain.ViewModel;

public class DueReminderViewModel
{
    public int BusinessId { get; set; }
    public int CustomerId { get; set; }
    public string BusinessName { get; set; } = "";
    public string CustomerName { get; set; } = "";
    public string Email { get; set; } = "";
    public DateOnly DueDate { get; set; }
    public int DaysBeforeDue { get; set; }
    public long BalanceCents { get; set; }
}
