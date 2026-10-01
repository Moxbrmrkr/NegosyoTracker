namespace Negosyo.Domain.Entity;

public class Audit
{
    public int Id { get; set; }
    public int BusinessId { get; set; }
    public int OwnerId { get; set; }
    public string Action { get; set; } = "";
    public int TargetId { get; set; }
    public string Details { get; set; } = "";
    public DateTime At { get; set; } = DateTime.UtcNow;
}
