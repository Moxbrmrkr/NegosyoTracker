namespace Negosyo.Domain.ViewModel;

public class TransactionFilterViewModel
{
    public int Page { get; set; } = 1;
    public int PageSize { get; set; } = 10;
    public string? Kind { get; set; }
    public string Status { get; set; } = "All";
    public string? Keyword { get; set; }
    public string? Date { get; set; }
    public int? CustomerId { get; set; }
    public bool ExcludeDebt { get; set; }
}
