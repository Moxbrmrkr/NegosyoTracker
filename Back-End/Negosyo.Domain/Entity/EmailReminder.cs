namespace Negosyo.Domain.Entity;

public class EmailReminder
{
    public int Id { get; set; }
    public int BusinessId { get; set; }
    public int CustomerId { get; set; }
    public DateOnly DueDate { get; set; }
    public int DaysBeforeDue { get; set; }
    public string Status { get; set; } = "Sending";
    public DateTime AttemptedAt { get; set; } = DateTime.UtcNow;
    public DateTime? SentAt { get; set; }
}
