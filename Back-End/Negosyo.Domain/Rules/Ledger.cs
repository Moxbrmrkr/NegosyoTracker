using System.Globalization;

namespace Negosyo.Domain.Rules;

public static class Ledger
{
    public static DateOnly Today => DateOnly.FromDateTime(
        TimeZoneInfo.ConvertTimeBySystemTimeZoneId(DateTime.UtcNow, "Asia/Manila"));

    public static string Text(string? value, int maxLength = 1000)
    {
        var trimmed = InputRules.Clean(value);
        var error = InputRules.TextError(value, maxLength, "Text", multiline: true);
        if (error != null) throw new RuleException(error);
        if (trimmed.Length > maxLength)
        {
            throw new RuleException($"Text must be at most {maxLength} characters.");
        }

        return trimmed;
    }

    public static DateOnly Date(string value)
    {
        if (!DateOnly.TryParseExact(
            value,
            "yyyy-MM-dd",
            CultureInfo.InvariantCulture,
            DateTimeStyles.None,
            out var date))
        {
            throw new RuleException("Use a valid date.");
        }

        if (date > Today || date < new DateOnly(2000, 1, 1))
        {
            throw new RuleException("Transaction date must be between January 2000 and today.");
        }

        return date;
    }

    public static void Money(decimal amount, bool allowZero = false)
    {
        var minimum = allowZero ? 0 : 0.01m;
        if (amount < minimum || amount > 999999999m || decimal.Round(amount, 2) != amount)
        {
            throw new RuleException("Enter a valid amount with at most two decimal places.");
        }
    }

    public static string Method(string method)
    {
        if (method != "Cash" && method != "GCash" && method != "Bank transfer" && method != "Credit card" && method != "Debit card")
        {
            throw new RuleException("Choose Cash, GCash, Bank transfer, Credit card, or Debit card.");
        }

        return method;
    }

    public static decimal Balance(
        Entry debt,
        List<Entry> entries,
        List<Allocation> allocations,
        DateOnly? asOf = null)
    {
        return Balance(debt, AllocatedAmounts(entries, allocations, asOf));
    }

    public static Dictionary<int, decimal> AllocatedAmounts(
        List<Entry> entries,
        List<Allocation> allocations,
        DateOnly? asOf = null)
    {
        var activePaymentIds = entries
            .Where(entry => entry.VoidedAt == null && (asOf == null || entry.Date <= asOf))
            .Select(entry => entry.Id).ToHashSet();
        return allocations.Where(allocation => activePaymentIds.Contains(allocation.PaymentId))
            .GroupBy(allocation => allocation.DebtId)
            .ToDictionary(group => group.Key, group => group.Sum(allocation => allocation.Amount));
    }

    public static decimal Balance(Entry debt, Dictionary<int, decimal> allocatedAmounts)
    {
        return debt.Amount - allocatedAmounts.GetValueOrDefault(debt.Id);
    }

    public static Audit Log(
        int businessId,
        int ownerId,
        string action,
        int target,
        string details = "")
    {
        return new Audit
        {
            BusinessId = businessId,
            OwnerId = ownerId,
            Action = action,
            TargetId = target,
            Details = details
        };
    }
}
