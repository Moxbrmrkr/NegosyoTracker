using System.ComponentModel.DataAnnotations;
namespace Negosyo.Domain.ViewModel;

public class RegisterViewModel
{
    [Required]
    public string Email { get; set; } = string.Empty;

    [Required]
    public string Password { get; set; } = string.Empty;

    [Required]
    public string BusinessName { get; set; } = string.Empty;

    [Required]
    public string OwnerName { get; set; } = string.Empty;
}
