using System.ComponentModel.DataAnnotations;
namespace Negosyo.Domain.ViewModel;

public class LoginViewModel
{
    [Required]
    public string Email { get; set; } = string.Empty;

    [Required]
    public string Password { get; set; } = string.Empty;
}
