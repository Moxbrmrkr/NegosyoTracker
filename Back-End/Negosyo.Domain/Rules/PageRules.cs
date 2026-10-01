namespace Negosyo.Domain.Rules;

public static class PageRules
{
    public static void Validate(int page, int pageSize)
    {
        if (page < 1 || page > 10000 || pageSize < 1 || pageSize > 100)
            throw new Negosyo.Domain.Exceptions.RuleException("Page must be 1–10000 and page size must be 1–100.");
    }
}
