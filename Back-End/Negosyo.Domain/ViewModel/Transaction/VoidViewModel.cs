using System.ComponentModel.DataAnnotations;
namespace Negosyo.Domain.ViewModel;

public class VoidViewModel
{
    [Required]
    public string Reason { get; set; } = string.Empty;
}
