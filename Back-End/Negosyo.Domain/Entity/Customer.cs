namespace Negosyo.Domain.Entity;

public class Customer
{
    public int Id { get; set; }
    public int BusinessId { get; set; }
    public string Name { get; set; } = "";
    public string Phone { get; set; } = "";
    public string Email { get; set; } = "";
    public string Notes { get; set; } = "";
    public bool Archived { get; set; }
    public bool EmailRemindersEnabled { get; set; }
}
