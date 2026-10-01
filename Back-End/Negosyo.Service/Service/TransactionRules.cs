using System.Globalization;
using static Negosyo.Domain.Rules.Ledger;
namespace Negosyo.Service.Service;

internal static class TransactionRules
{
    public static async Task RecordAsync(ITransactionRepository repository, ICustomerRepository customers, IBusinessRepository businesses, IAuditRepository audits, IUnitOfWork unitOfWork, int businessId, int ownerId, TransactionViewModel request)
    {
        Money(request.Amount);
        var date = Date(request.Date);
        var notes = Text(request.Notes);
        var entries = await repository.GetLedgerEntriesAsync(businessId);
        var allocations = await repository.GetLedgerAllocationsAsync(businessId);
        Customer? customer = null;
        if (request.CustomerId.HasValue)
            customer = await customers.FindActiveAsync(businessId, request.CustomerId.Value) ?? throw new RuleException("Customer is unavailable.");
        async Task<Entry> AddAsync(string kind, decimal amount, int? saleId = null)
        {
            var e = new Entry
            {
                BusinessId = businessId,
                Kind = kind,
                Amount = amount,
                Date = date,
                CustomerId = customer?.Id,
                Notes = notes,
                SaleId = saleId
            };
            repository.AddEntry(e);
            // Save inside the caller's transaction before linking children or audit targets.
            await unitOfWork.SaveChangesAsync();
            audits.Add(Log(businessId, ownerId, "Recorded " + kind, e.Id, notes));
            return e;
        }
        DateOnly Due()
        {
            if (!DateOnly.TryParseExact(request.DueDate, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var d) || d < date)
                throw new RuleException("Due date is required and cannot be before the transaction date.");
            return d;
        }
        switch (request.Kind)
        {
            case "Sale":
                Money(request.PaidNow, true);
                if (request.PaidNow > request.Amount)
                    throw new RuleException("Amount paid cannot exceed the sale.");
                if (request.PaidNow < request.Amount && customer == null)
                    throw new RuleException("Choose a customer for an unpaid sale.");
                var sale = await AddAsync("Sale", request.Amount);
                if (request.PaidNow > 0)
                {
                    var payment = await AddAsync("Payment", request.PaidNow, sale.Id);
                    payment.Method = Method(request.Method);
                }
                if (request.PaidNow < request.Amount)
                {
                    var debt = await AddAsync("Debt", request.Amount - request.PaidNow, sale.Id);
                    debt.DueDate = Due();
                }
                break;
            case "Opening":
                if (customer == null)
                    throw new RuleException("Choose a customer.");
                var opening = await AddAsync("Opening", request.Amount);
                opening.DueDate = Due();
                break;
            case "Expense":
                var business = await businesses.GetDetailsAsync(businessId) ?? throw new RuleException("Business not found.", 404);
                var category = Text(request.Category, 80);
                if (!business.Categories.Split(',').Contains(category))
                    throw new RuleException("Choose a configured expense category.");
                var expense = await AddAsync("Expense", request.Amount);
                expense.CustomerId = null;
                expense.Category = category;
                expense.Method = Method(request.Method);
                break;
            case "Payment":
                if (customer == null)
                    throw new RuleException("Choose a customer.");
                var debts = entries
                    .Where(x => x.CustomerId == customer.Id && x.VoidedAt == null && (x.Kind == "Debt" || x.Kind == "Opening") && x.Date <= date && (request.DebtId == null || x.Id == request.DebtId))
                    .OrderBy(x => x.DueDate)
                    .ThenBy(x => x.CreatedAt)
                    .ToList();
                var allocatedAmounts = AllocatedAmounts(entries, allocations);
                var eligible = debts
                    .Where(x => Balance(x, allocatedAmounts) > 0)
                    .ToList();
                if (request.Amount > eligible.Sum(x => Balance(x, allocatedAmounts)))
                    throw new RuleException("Payment exceeds the outstanding balance available on this date.");
                var receipt = await AddAsync("Payment", request.Amount);
                receipt.Method = Method(request.Method);
                var remaining = request.Amount;
                foreach (var debt in eligible)
                {
                    var part = Math.Min(remaining, Balance(debt, allocatedAmounts));
                    if (part <= 0)
                        continue;
                    repository.AddAllocation(new Allocation
                    {
                        BusinessId = businessId,
                        DebtId = debt.Id,
                        PaymentId = receipt.Id,
                        Amount = part
                    });
                    remaining -= part;
                }
                break;
            default:
                throw new RuleException("Unknown transaction type.");
        }
    }

    public static async Task VoidAsync(ITransactionRepository repository, IAuditRepository audits, int businessId, int ownerId, int id, string reason)
    {
        reason = Text(reason, 500);
        if (reason.Length < 3)
            throw new RuleException("Provide a reason for voiding.");
        var e = await repository.FindForUpdateAsync(businessId, id) ?? throw new RuleException("Transaction not found.", 404);
        if (e.VoidedAt != null)
            throw new RuleException("Transaction has already been voided.");
        if (e.Kind == "Debt")
            throw new RuleException("Void the original sale to reverse this debt.");
        var related = new List<Entry> { e };
        if (e.Kind == "Sale" || e.Kind == "Opening")
        {
            var debts = e.Kind == "Opening" ? new List<Entry> { e } : await repository.GetSaleDebtsAsync(businessId, id);
            var debtIds = debts
                .Select(x => x.Id)
                .ToList();
            if (await repository.HasActiveCollectionsAsync(businessId, debtIds))
                throw new RuleException("Void subsequent payments before voiding this sale or opening balance.");
            if (e.Kind == "Sale")
                related.AddRange(await repository.GetSaleEntriesAsync(businessId, id));
        }
        if (e.Kind == "Payment" && e.SaleId != null)
            throw new RuleException("This payment was recorded with a sale. Void the sale to correct it.");
        foreach (var row in related)
        {
            row.VoidedAt = DateTime.UtcNow;
            row.VoidReason = reason;
            audits.Add(Log(businessId, ownerId, "Voided " + row.Kind, row.Id, reason));
        }
    }
}
