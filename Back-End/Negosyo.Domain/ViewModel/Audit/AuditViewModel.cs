namespace Negosyo.Domain.ViewModel;

public class AuditViewModel
{
    public int Id { get; set; }
    public int BusinessId { get; set; }
    public int OwnerId { get; set; }
    public string Action { get; set; } = string.Empty;
    public int TargetId { get; set; }
    public string Details { get; set; } = string.Empty;
    public DateTime At { get; set; }
}
