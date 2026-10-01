using System.Net;
using System.Net.Mail;
using System.Text;
namespace Negosyo.Service.Service;

public class MailService : IMailService
{
    private readonly IConfiguration _configuration;
    private readonly IWebHostEnvironment _environment;

    public MailService(
        IConfiguration configuration,
        IWebHostEnvironment environment)
    {
        _configuration = configuration;
        _environment = environment;
    }

    public bool Available => _environment.IsDevelopment() || !string.IsNullOrWhiteSpace(_configuration["Mail:Host"]);
    public async Task Send(string email, string subject, string body)
    {
        if (_environment.IsDevelopment())
        {
            var directory = Path.Combine(_environment.ContentRootPath, _configuration["Mail:PickupDirectory"] ?? "dev-mail");
            Directory.CreateDirectory(directory);
            await File.WriteAllTextAsync(Path.Combine(directory, Guid.NewGuid() + ".txt"), $"To: {email}\nSubject: {subject}\n\n{body}", Encoding.UTF8);
            return;
        }
        if (!Available)
            throw new RuleException("Email delivery is not configured.", 503);
        using var message = new MailMessage(_configuration["Mail:From"]!, email, subject, body);
        using var client = new SmtpClient(_configuration["Mail:Host"], _configuration.GetValue("Mail:Port", 587)) { EnableSsl = true, Credentials = new NetworkCredential(_configuration["Mail:User"], _configuration["Mail:Password"]) };
        await client.SendMailAsync(message);
    }

    public string Link(string action, string email, string token)
    {
        var origin = _configuration["PublicOrigin"] ?? (_environment.IsDevelopment() ? "http://127.0.0.1:5087" : throw new InvalidOperationException("PublicOrigin is required."));
        return $"{origin.TrimEnd('/')}/?action={action}&email={Uri.EscapeDataString(email)}&token={Uri.EscapeDataString(token)}";
    }
}
