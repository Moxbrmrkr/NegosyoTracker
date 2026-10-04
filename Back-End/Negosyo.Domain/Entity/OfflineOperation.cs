namespace Negosyo.Domain.Entity;
public class OfflineOperation
{
    public int Id { get; set; }
    public int BusinessId { get; set; }
    public int OwnerId { get; set; }
    public string Key { get; set; } = "";
    public string Hash { get; set; } = "";
    public string Result { get; set; } = "";
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
