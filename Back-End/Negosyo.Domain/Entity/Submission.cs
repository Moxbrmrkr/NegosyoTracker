namespace Negosyo.Domain.Entity;

public class Submission
{
    public int Id { get; set; }
    public int BusinessId { get; set; }
    public string Key { get; set; } = "";
    public string Hash { get; set; } = "";
}
