using System.Data.Common;
using Microsoft.EntityFrameworkCore;

namespace Negosyo.Repository.Repository;

public class BalanceRepository : IBalanceRepository
{
    private readonly AppDb _dbContext;
    private string IntegerType => _dbContext.Database.IsSqlite() ? "INTEGER" : "SIGNED";

    public BalanceRepository(AppDb dbContext)
    {
        _dbContext = dbContext;
    }

    // Sum integer cents in SQL; SQLite's floating-point SUM is never used for money totals.
    private string Cents(string column) => $"CAST(ROUND({column} * 100, 0) AS {IntegerType})";
    private string Sum(string value) => $"CAST(COALESCE(SUM({value}), 0) AS {IntegerType})";

    private DbParameter Parameter(string name, object value)
    {
        using var command = _dbContext.Database.GetDbConnection().CreateCommand();
        var parameter = command.CreateParameter();
        parameter.ParameterName = name;
        parameter.Value = value;
        return parameter;
    }

    private object[] Parameters(int businessId, DateOnly asOf, int? customerId = null, DateOnly? cutoff = null)
    {
        var values = new List<object>
        {
            Parameter("businessId", businessId), Parameter("asOf", asOf.ToString("yyyy-MM-dd"))
        };
        if (customerId.HasValue)
            values.Add(Parameter("customerId", customerId.Value));
        if (cutoff.HasValue)
            values.Add(Parameter("cutoff", cutoff.Value.ToString("yyyy-MM-dd")));
        return values.ToArray();
    }

    private string DebtSql(bool forCustomer = false) => $"""
        SELECT d.Id, d.CustomerId, d.Kind, d.Amount, d.Date, d.DueDate, d.CreatedAt,
               {Cents("d.Amount")} - COALESCE(paid.PaidCents, 0) AS BalanceCents
        FROM tb_entries d
        LEFT JOIN (
            SELECT a.DebtId, {Sum(Cents("a.Amount"))} AS PaidCents
            FROM tb_allocations a
            INNER JOIN tb_entries p ON p.Id = a.PaymentId AND p.BusinessId = @businessId
            WHERE a.BusinessId = @businessId AND p.VoidedAt IS NULL AND p.Date <= @asOf
            GROUP BY a.DebtId
        ) paid ON paid.DebtId = d.Id
        WHERE d.BusinessId = @businessId AND d.VoidedAt IS NULL
          AND d.Kind IN ('Debt', 'Opening', 'Loan') AND d.Date <= @asOf
          {(forCustomer ? "AND d.CustomerId = @customerId AND d.Date <= @cutoff" : "")}
        """;

    public async Task<List<CustomerBalanceViewModel>> GetCustomerBalancesAsync(int businessId, DateOnly asOf)
    {
        var sql = $"""
            SELECT CustomerId, {Sum("BalanceCents")} AS OutstandingCents,
                   {Sum("CASE WHEN DueDate < @asOf AND BalanceCents > 0 THEN BalanceCents ELSE 0 END")} AS OverdueCents
            FROM ({DebtSql()}) balances
            GROUP BY CustomerId
            """;
        var rows = await _dbContext.Database.SqlQueryRaw<CustomerBalanceRow>(sql, Parameters(businessId, asOf)).ToListAsync();
        return rows.Select(row => new CustomerBalanceViewModel
        {
            CustomerId = row.CustomerId,
            Outstanding = row.OutstandingCents / 100m,
            Overdue = row.OverdueCents / 100m
        }).ToList();
    }

    public async Task<decimal> GetCustomerBalanceAsync(int businessId, int customerId)
    {
        var sql = $"SELECT {Sum("BalanceCents")} AS Value FROM ({DebtSql(true)}) balances";
        var cents = await _dbContext.Database.SqlQueryRaw<long>(sql,
            Parameters(businessId, Ledger.Today, customerId, Ledger.Today)).SingleAsync();
        return cents / 100m;
    }

    public async Task<List<DailyReportViewModel>> GetDailyTotalsAsync(int businessId, DateOnly start, DateOnly end)
    {
        var sql = $"""
            SELECT Date, CASE WHEN Kind = 'Payment' AND SaleId IS NOT NULL THEN 'SalePayment'
                             ELSE Kind END AS Kind, {Sum(Cents("Amount"))} AS AmountCents
            FROM tb_entries
            WHERE BusinessId = @businessId AND VoidedAt IS NULL AND Date >= @start AND Date <= @end
              AND Kind IN ('Sale', 'Payment', 'Expense', 'Loan')
            GROUP BY Date, CASE WHEN Kind = 'Payment' AND SaleId IS NOT NULL THEN 'SalePayment' ELSE Kind END
            """;
        var rows = await _dbContext.Database.SqlQueryRaw<DailyTotalRow>(sql,
            Parameter("businessId", businessId), Parameter("start", start.ToString("yyyy-MM-dd")),
            Parameter("end", end.ToString("yyyy-MM-dd"))).ToListAsync();
        return rows.GroupBy(row => row.Date).Select(group => new DailyReportViewModel
        {
            Date = group.Key,
            Sales = group.Where(row => row.Kind == "Sale").Sum(row => row.AmountCents) / 100m,
            SalesReceived = group.Where(row => row.Kind == "SalePayment").Sum(row => row.AmountCents) / 100m,
            Collections = group.Where(row => row.Kind == "Payment").Sum(row => row.AmountCents) / 100m,
            LoansGiven = group.Where(row => row.Kind == "Loan").Sum(row => row.AmountCents) / 100m,
            Received = group.Where(row => row.Kind is "Payment" or "SalePayment").Sum(row => row.AmountCents) / 100m,
            Expenses = group.Where(row => row.Kind == "Expense").Sum(row => row.AmountCents) / 100m
        }).ToList();
    }

    private IQueryable<DebtBalanceRow> CustomerDebts(int businessId, int customerId, DateOnly cutoff, int? debtId)
    {
        var query = _dbContext.Database.SqlQueryRaw<DebtBalanceRow>(DebtSql(true),
            Parameters(businessId, Ledger.Today, customerId, cutoff));
        return debtId.HasValue ? query.Where(row => row.Id == debtId.Value) : query;
    }

    private static DebtBalanceViewModel ViewModel(DebtBalanceRow row) => new()
    {
        Id = row.Id,
        CustomerId = row.CustomerId,
        Kind = row.Kind,
        Amount = row.Amount,
        Outstanding = row.BalanceCents / 100m,
        Date = row.Date,
        DueDate = row.DueDate,
        CreatedAt = row.CreatedAt
    };

    public async Task<PageViewModel<DebtBalanceViewModel>> GetDebtPageAsync(int businessId, int customerId,
        int page, int pageSize, bool unpaidOnly, DateOnly cutoff, int? debtId)
    {
        var query = CustomerDebts(businessId, customerId, cutoff, debtId);
        if (unpaidOnly)
            query = query.Where(row => row.BalanceCents > 0);
        var count = await query.LongCountAsync();
        var total = await query.SumAsync(row => row.BalanceCents);
        var rows = await query.OrderBy(row => row.DueDate).ThenBy(row => row.CreatedAt).ThenBy(row => row.Id)
            .Skip((page - 1) * pageSize).Take(pageSize).ToListAsync();
        return new PageViewModel<DebtBalanceViewModel>
        {
            Items = rows.Select(ViewModel).ToList(),
            Page = page,
            PageSize = pageSize,
            TotalCount = count,
            HasMore = (long)page * pageSize < count,
            ActiveTotal = total / 100m
        };
    }

    public async Task<List<DebtBalanceViewModel>> GetPayableDebtsAsync(int businessId, int customerId, DateOnly cutoff, int? debtId)
    {
        var rows = await CustomerDebts(businessId, customerId, cutoff, debtId)
            .Where(row => row.BalanceCents > 0)
            .OrderBy(row => row.DueDate).ThenBy(row => row.CreatedAt).ThenBy(row => row.Id)
            .Take(10001).ToListAsync();
        QueryLimits.RequireComplete(rows, 10000);
        return rows.Select(ViewModel).ToList();
    }

    public class CustomerBalanceRow
    {
        public int CustomerId { get; set; }
        public long OutstandingCents { get; set; }
        public long OverdueCents { get; set; }
    }
    public class DailyTotalRow
    {
        public DateOnly Date { get; set; }
        public string Kind { get; set; } = string.Empty;
        public long AmountCents { get; set; }
    }
    public class DebtBalanceRow
    {
        public int Id { get; set; }
        public int CustomerId { get; set; }
        public string Kind { get; set; } = string.Empty;
        public decimal Amount { get; set; }
        public DateOnly Date { get; set; }
        public DateOnly? DueDate { get; set; }
        public DateTime CreatedAt { get; set; }
        public long BalanceCents { get; set; }
    }
}
