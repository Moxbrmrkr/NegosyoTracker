using System.Text.Json;
using Negosyo.Domain.Rules;
using Negosyo.Domain.Entity;
using Negosyo.Domain.ViewModel;
using Negosyo.Domain.Exceptions;
internal static class ValidationChecks
{
    public static void Run(Action<bool, string> check)
    {
        using var json = JsonDocument.Parse(File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "validation-cases.json")));
        foreach (var item in json.RootElement.EnumerateArray())
        {
            var kind = item.GetProperty("kind").GetString(); var value = item.GetProperty("value").GetString()!;
            bool Flag(string key, bool defaultValue) => item.TryGetProperty(key, out var flag) ? flag.GetBoolean() : defaultValue;
            var error = kind switch {
                "name" => InputRules.NameError(value), "business" => InputRules.NameError(value, true),
                "email" => InputRules.EmailError(value, Flag("required", true)), "phone" => InputRules.PhoneError(value),
                "password" => InputRules.PasswordError(value, Flag("fresh", true)), "categories" => InputRules.CategoriesError(value),
                _ => InputRules.TextError(value, item.GetProperty("limit").GetInt32(), "Text", multiline: Flag("multiline", false))
            };
            check((error == null) == item.GetProperty("valid").GetBoolean(), "Shared validation case: " + kind + " (" + (item.GetProperty("valid").GetBoolean() ? "accepted" : "rejected") + ")");
        }
        var existing = new Customer {Id = 1, Name = "Legacy 123", Phone = "Old extension 2", Email = ""};
        InputRules.Customer(new CustomerViewModel {Name = existing.Name, Phone = existing.Phone, Notes = "Updated notes"}, existing);
        check(true, "Unchanged legacy customer fields permit unrelated edits");
        check(InputRules.TextError("broken\uD800", 100, "Text") != null, "Malformed Unicode is rejected without a server error");
        try { InputRules.Require(("name", InputRules.NameError("Name123")), ("email", InputRules.EmailError("bad"))); throw new Exception("Expected validation failure"); }
        catch (RuleException e) { check(e.Status == 400 && e.Fields?.Count == 2, "Backend validation returns safe errors for each affected field"); }
    }
}
