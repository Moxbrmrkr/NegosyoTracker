namespace Negosyo.Service.Abstract;

public interface IMailService
{
    bool Available {
        get;
    }
    Task Send(string email, string subject, string body);
    string Link(string action, string email, string token);
}
