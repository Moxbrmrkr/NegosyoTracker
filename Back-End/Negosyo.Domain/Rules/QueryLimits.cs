namespace Negosyo.Domain.Rules;

public static class QueryLimits
{
    public const int Customers = 5000;
    public const int LedgerEntries = 50000;
    public const int Allocations = 100000;
    public const int ExportRows = 10000;
    public const int ReportDays = 366;

    public static List<T> RequireComplete<T>(List<T> rows, int maximum)
    {
        if (rows.Count > maximum)
            throw new Negosyo.Domain.Exceptions.RuleException(
                "This data set is too large for this operation. Narrow the date range or contact support.", 422);
        return rows;
    }
}
