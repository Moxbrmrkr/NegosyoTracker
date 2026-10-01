namespace Negosyo.Domain.Exceptions;

public class RuleException(string message, int status = 400) : Exception(message)
{
    public int Status {
        get;
    } = status;
}
