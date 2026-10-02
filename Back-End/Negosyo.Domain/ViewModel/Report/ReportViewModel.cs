namespace Negosyo.Domain.ViewModel;

public class ReportViewModel
{
    public decimal Sales { get; set; }
    public decimal SalesReceived { get; set; }
    public decimal Collections { get; set; }
    public decimal LoansGiven { get; set; }

    public decimal Received { get; set; }

    public decimal Expenses { get; set; }

    public decimal NetCash { get; set; }

    public decimal Outstanding { get; set; }

    public decimal Overdue { get; set; }

    public IEnumerable<DailyReportViewModel> Days { get; set; } = [];
}
