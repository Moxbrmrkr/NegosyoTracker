using System.ComponentModel.DataAnnotations;
namespace Negosyo.Domain.ViewModel;

public class BusinessViewModel
{
    [Required]
    public string Name { get; set; } = string.Empty;

    [Required]
    public string OwnerName { get; set; } = string.Empty;

    [Required]
    public string Categories { get; set; } = string.Empty;
}
