namespace Negosyo.Domain.ViewModel;

public class DailyReportViewModel
{
    public DateOnly Date { get; set; }

    public decimal Sales { get; set; }
    public decimal SalesReceived { get; set; }
    public decimal Collections { get; set; }
    public decimal LoansGiven { get; set; }

    public decimal Received { get; set; }

    public decimal Expenses { get; set; }
}
