namespace Negosyo.Domain.ViewModel;

public class CustomerDetailsViewModel
{
    public int Id { get; set; }
    public int BusinessId { get; set; }
    public string Name { get; set; } = string.Empty;
    public string Phone { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string Notes { get; set; } = string.Empty;
    public bool Archived { get; set; }
    public bool EmailRemindersEnabled { get; set; }
    public decimal Outstanding { get; set; }
    public decimal Overdue { get; set; }
}
