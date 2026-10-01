using System.ComponentModel.DataAnnotations;
namespace Negosyo.Domain.ViewModel;

public class TokenViewModel
{
    [Required]
    public string Email { get; set; } = string.Empty;

    [Required]
    public string Token { get; set; } = string.Empty;

    public string? Password { get; set; }
}
