using System.ComponentModel.DataAnnotations;
namespace Negosyo.Domain.ViewModel;

public class EmailViewModel
{
    [Required]
    public string Email { get; set; } = string.Empty;
}
