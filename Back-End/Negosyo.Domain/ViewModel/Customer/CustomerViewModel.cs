using System.ComponentModel.DataAnnotations;
namespace Negosyo.Domain.ViewModel;

public class CustomerViewModel
{
    [Required]
    public string Name { get; set; } = string.Empty;

    public string? Phone { get; set; }

    public string? Email { get; set; }

    public string? Notes { get; set; }

    public bool Archived { get; set; } = false;
    public bool EmailRemindersEnabled { get; set; }
}
