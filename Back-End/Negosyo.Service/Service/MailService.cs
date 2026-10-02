using System.Net;
using System.Net.Mail;
using System.Text;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
namespace Negosyo.Service.Service;

public class MailService : IMailService
{
    private readonly IConfiguration _configuration;
    private readonly IWebHostEnvironment _environment;
    private readonly IHttpClientFactory _httpClients;

    public MailService(
        IConfiguration configuration,
        IWebHostEnvironment environment,
        IHttpClientFactory httpClients)
    {
        _configuration = configuration;
        _environment = environment;
        _httpClients = httpClients;
    }

    public bool Available => _environment.IsDevelopment() || (_configuration["Mail:Provider"] == "Mailjet"
        ? !string.IsNullOrWhiteSpace(_configuration["Mail:ApiKey"])
            && !string.IsNullOrWhiteSpace(_configuration["Mail:ApiSecret"])
            && !string.IsNullOrWhiteSpace(_configuration["Mail:From"])
        : !string.IsNullOrWhiteSpace(_configuration["Mail:Host"]));
    public async Task Send(string email, string subject, string body, string? htmlBody = null)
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
        if (_configuration["Mail:Provider"] == "Mailjet")
        {
            await SendMailjet(email, subject, body, htmlBody);
            return;
        }
        using var message = new MailMessage(_configuration["Mail:From"]!, email, subject, body);
        if (htmlBody != null)
            message.AlternateViews.Add(AlternateView.CreateAlternateViewFromString(htmlBody, Encoding.UTF8, "text/html"));
        message.BodyEncoding = Encoding.UTF8;
        message.SubjectEncoding = Encoding.UTF8;
        using var client = new SmtpClient(_configuration["Mail:Host"], _configuration.GetValue("Mail:Port", 587)) { EnableSsl = true, Credentials = new NetworkCredential(_configuration["Mail:User"], _configuration["Mail:Password"]) };
        await client.SendMailAsync(message);
    }

    private async Task SendMailjet(string email, string subject, string body, string? htmlBody)
    {
        using var client = _httpClients.CreateClient("TransactionalMail");
        using var request = new HttpRequestMessage(HttpMethod.Post, "https://api.mailjet.com/v3.1/send");
        var credentials = _configuration["Mail:ApiKey"] + ":" + _configuration["Mail:ApiSecret"];
        request.Headers.Authorization = new AuthenticationHeaderValue("Basic",
            Convert.ToBase64String(Encoding.UTF8.GetBytes(credentials)));
        request.Content = JsonContent.Create(new {
            Messages = new[] { new {
                From = new { Email = _configuration["Mail:From"], Name = "Negosyo Tracker" },
                To = new[] { new { Email = email } },
                Subject = subject,
                TextPart = body,
                HTMLPart = htmlBody,
                TrackClicks = "disabled",
                TrackOpens = "disabled"
            } }
        }, options: new JsonSerializerOptions { PropertyNamingPolicy = null });
        try
        {
            using var response = await client.SendAsync(request);
            if (!response.IsSuccessStatusCode)
                throw new RuleException("Email delivery is temporarily unavailable. Please try again later.", 503);
            using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
            if (!json.RootElement.TryGetProperty("Messages", out var messages)
                || messages.ValueKind != JsonValueKind.Array || messages.GetArrayLength() != 1
                || !messages[0].TryGetProperty("Status", out var status)
                || status.GetString() != "success")
                throw new RuleException("Email delivery is temporarily unavailable. Please try again later.", 503);
        }
        catch (Exception error) when (error is HttpRequestException or TaskCanceledException or JsonException or InvalidOperationException)
        {
            // Provider responses can contain addresses and tokens. Never expose them to the caller.
            throw new RuleException("Email delivery is temporarily unavailable. Please try again later.", 503);
        }
    }

    public string Link(string action, string email, string token)
    {
        var origin = _configuration["PublicOrigin"] ?? (_environment.IsDevelopment() ? "http://127.0.0.1:5087" : throw new InvalidOperationException("PublicOrigin is required."));
        return $"{origin.TrimEnd('/')}/?action={action}&email={Uri.EscapeDataString(email)}&token={Uri.EscapeDataString(token)}";
    }
}
