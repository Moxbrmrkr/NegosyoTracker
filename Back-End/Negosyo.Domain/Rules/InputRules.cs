using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;

namespace Negosyo.Domain.Rules;

public static class InputRules
{
    public static string Clean(string? value)
    {
        try { return (value ?? "").Normalize(NormalizationForm.FormC).Trim(); }
        catch (ArgumentException) { return (value ?? "").Trim(); }
    }
    private static bool InvalidUnicode(string value)
    {
        for (var i = 0; i < value.Length; i++)
        {
            if (!char.IsSurrogate(value[i])) continue;
            if (i + 1 >= value.Length || !char.IsSurrogatePair(value, i)) return true;
            i++;
        }
        return false;
    }
    private static bool Hidden(string value, bool multiline = false) => InvalidUnicode(value) || value.EnumerateRunes().Any(rune =>
        !(multiline && rune.Value is 9 or 10 or 13) && Rune.GetUnicodeCategory(rune) is UnicodeCategory.Control or UnicodeCategory.Format or UnicodeCategory.Surrogate);
    public static string? TextError(string? value, int limit, string label, bool required = false, bool multiline = false)
    {
        var text = Clean(value);
        if (required && text.Length == 0) return $"{label} is required.";
        if (text.Length > limit) return $"{label} must be {limit} characters or fewer.";
        return Hidden(value ?? "", multiline) ? $"{label} contains unsupported hidden or control characters." : null;
    }
    private static bool Matches(string value, string pattern) => Regex.IsMatch(value, pattern, RegexOptions.CultureInvariant, TimeSpan.FromMilliseconds(100));
    public static string? NameError(string? value, bool business = false)
    {
        var basic = TextError(value, 100, business ? "Business name" : "Name", true);
        if (basic != null) return basic;
        var text = Clean(value);
        var punctuation = business ? " .,'’&()/#:+%$₱!–—-" : " .'’–—-";
        var valid = text.EnumerateRunes().All(rune => Rune.IsLetter(rune) || Rune.GetUnicodeCategory(rune) is UnicodeCategory.NonSpacingMark or UnicodeCategory.SpacingCombiningMark or UnicodeCategory.EnclosingMark
            || (business && Rune.IsNumber(rune)) || punctuation.Contains(rune.ToString(), StringComparison.Ordinal));
        return valid && text.EnumerateRunes().Any(Rune.IsLetter) ? null : business
            ? "Use letters, numbers and ordinary business punctuation."
            : "Use letters, spaces, apostrophes, hyphens or periods; no numbers or other symbols.";
    }
    public static string? EmailError(string? value, bool required = true)
    {
        var basic = TextError(value, 254, "Email address", required);
        if (basic != null) return basic;
        var text = Clean(value);
        if (text.Length == 0) return null;
        var parts = text.Split('@');
        if (parts.Length != 2) return "Enter a valid email address.";
        var local = parts[0]; var labels = parts[1].Split('.');
        return local.Length <= 64 && Matches(local, @"\A[A-Za-z0-9!#$%&'*+/=?^_`{|}~.-]+\z") && !local.StartsWith('.') && !local.EndsWith('.') && !local.Contains("..")
            && labels.Length >= 2 && labels.All(label => Matches(label, @"\A[\p{L}\p{N}](?:[\p{L}\p{N}-]{0,61}[\p{L}\p{N}])?\z"))
            ? null : "Enter a valid email address, such as name@example.com.";
    }
    public static string? PhoneError(string? value)
    {
        var basic = TextError(value, 40, "Phone number");
        if (basic != null) return basic;
        var text = Clean(value);
        if (text.Length == 0) return null;
        var depth = 0;
        foreach (var c in text) { if (c == '(') depth++; if (c == ')') depth--; if (depth < 0 || depth > 1) return "Enter a valid phone number."; }
        var digits = text.Count(c => c is >= '0' and <= '9');
        return Matches(text, @"\A\+?[0-9 ()-]+\z") && digits is >= 7 and <= 15 && depth == 0 ? null : "Use 7–15 digits, with an optional leading +, spaces, hyphens or parentheses.";
    }
    public static string? PasswordError(string? value, bool fresh = true)
    {
        if (string.IsNullOrEmpty(value)) return "Password is required.";
        if (!fresh) return null;
        if (Hidden(value)) return "Password contains unsupported hidden or control characters.";
        return value.Length is >= 10 and <= 128 && value.Any(c => c is >= 'A' and <= 'Z') && value.Any(c => c is >= 'a' and <= 'z') && value.Any(c => c is >= '0' and <= '9') && value.Any(c => !(c is >= 'A' and <= 'Z' or >= 'a' and <= 'z' or >= '0' and <= '9'))
            ? null : "Use 10–128 characters, including uppercase, lowercase, a number and a symbol.";
    }
    public static string? CategoriesError(string? value) => TextError(value, 256, "Expense categories", true)
        ?? (Clean(value).Split(',').Any(category => Clean(category).Length is < 1 or > 80) ? "Each category must contain 1–80 characters; separate categories with commas." : null);
    public static void Require(params (string Field, string? Error)[] fields)
    {
        var errors = fields.Where(field => field.Error != null).ToDictionary(field => field.Field, field => field.Error!);
        if (errors.Count > 0) throw new RuleException("Check the highlighted fields.", fields: errors);
    }
    public static void Customer(CustomerViewModel request, Entity.Customer? existing = null)
    {
        bool Changed(string? next, string? old) => existing == null || existing.Id == 0 || Clean(next) != Clean(old);
        Require(("name", Changed(request.Name, existing?.Name) ? NameError(request.Name) : null),
            ("phone", Changed(request.Phone, existing?.Phone) ? PhoneError(request.Phone) : null),
            ("email", Changed(request.Email, existing?.Email) || (request.EmailRemindersEnabled && existing?.EmailRemindersEnabled != true) ? EmailError(request.Email, request.EmailRemindersEnabled) : null),
            ("notes", TextError(request.Notes, 1000, "Notes", multiline: true)));
    }
    public static string? MoneyError(decimal value, bool zero = false) => value < (zero ? 0 : 0.01m) || value > 999999999m || decimal.Round(value, 2) != value ? "Enter a valid amount with at most two decimal places." : null;
    public static string? DateError(string? value) => !DateOnly.TryParseExact(value, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var date) || date < new DateOnly(2000, 1, 1) || date > Ledger.Today ? "Choose a valid date between January 1, 2000 and today." : null;
    public static void Transaction(TransactionViewModel request)
    {
        var needsDue = request.Kind is "Loan" or "Opening" || (request.Kind == "Sale" && request.PaidNow < request.Amount);
        var needsMethod = request.Kind is "Loan" or "Expense" or "Payment" || (request.Kind == "Sale" && request.PaidNow > 0);
        var dueValid = DateOnly.TryParseExact(request.DueDate, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var due)
            && DateOnly.TryParseExact(request.Date, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var date) && due >= date;
        Require(("amount", MoneyError(request.Amount)), ("date", DateError(request.Date)),
            ("paidNow", request.Kind == "Sale" ? MoneyError(request.PaidNow, true) ?? (request.PaidNow > request.Amount ? "Amount paid cannot exceed the sale amount." : null) : null),
            ("dueDate", needsDue && !dueValid ? "Choose a due date on or after the transaction date." : null),
            ("method", needsMethod && request.Method is not ("Cash" or "GCash" or "Bank transfer" or "Credit card" or "Debit card") ? "Choose a valid payment method." : null),
            ("kind", request.Kind is not ("Sale" or "Expense" or "Payment" or "Loan" or "Opening") ? "Choose a valid transaction type." : null),
            ("notes", TextError(request.Notes, 1000, "Notes", multiline: true)));
    }
    public static void ReportRange(string from, string to)
    {
        Require(("from", DateError(from)), ("to", DateError(to)));
        var start = DateOnly.ParseExact(from, "yyyy-MM-dd", CultureInfo.InvariantCulture);
        var end = DateOnly.ParseExact(to, "yyyy-MM-dd", CultureInfo.InvariantCulture);
        Require(("to", end < start ? "End date cannot precede the start date." : end.DayNumber - start.DayNumber >= 366 ? "Choose a range of 366 days or fewer." : null));
    }
    public static void Notes(string? value) => Require(("notes", TextError(value, 1000, "Notes", multiline: true)));
    public static void Void(string? reason) => Require(("reason", TextError(reason, 500, "Reason", true, true) ?? (Clean(reason).Length < 3 ? "Provide a reason of at least 3 characters." : null)));
}
