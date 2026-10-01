namespace Negosyo.Domain.ViewModel;

public class BusinessStateViewModel
{
    public BusinessDetailsViewModel Business { get; set; } = new();

    public string? Email { get; set; }

    public DateOnly Today { get; set; }

    public List<CustomerDetailsViewModel> Customers { get; set; } = [];

    public List<EntryViewModel> Entries { get; set; } = [];

    public List<AllocationViewModel> Allocations { get; set; } = [];

    public List<AuditViewModel> Audits { get; set; } = [];
}
