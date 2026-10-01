using System.ComponentModel.DataAnnotations;
namespace Negosyo.Domain.ViewModel;

public class PasswordViewModel
{
    [Required]
    public string CurrentPassword { get; set; } = string.Empty;

    [Required]
    public string NewPassword { get; set; } = string.Empty;
}
