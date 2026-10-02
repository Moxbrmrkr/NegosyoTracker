namespace Negosyo.Domain.ViewModel;

public class BusinessOverviewViewModel
{
    public BusinessDetailsViewModel Business { get; set; } = new();
    public string? Email { get; set; }
    public DateOnly Today { get; set; }
    public List<CustomerDetailsViewModel> Customers { get; set; } = [];
    public List<EntryViewModel> RecentEntries { get; set; } = [];
    public LedgerSummaryViewModel Summary { get; set; } = new();
}

public class LedgerSummaryViewModel
{
    public decimal Sales { get; set; }
    public decimal SalesReceived { get; set; }
    public decimal Collections { get; set; }
    public decimal LoansGiven { get; set; }
    public decimal Received { get; set; }
    public decimal Expenses { get; set; }
    public decimal Outstanding { get; set; }
    public decimal Overdue { get; set; }
    public int UnpaidCustomers { get; set; }
    public int ActiveCustomers { get; set; }
}
