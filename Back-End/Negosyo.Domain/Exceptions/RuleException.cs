namespace Negosyo.Domain.Exceptions;

public class RuleException(string message, int status = 400, Dictionary<string, string>? fields = null) : Exception(message)
{
    public Dictionary<string, string>? Fields { get; } = fields;
    public int Status {
        get;
    } = status;
}
