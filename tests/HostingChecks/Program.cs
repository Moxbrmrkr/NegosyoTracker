using System.Net;
using System.Text.Json;
using System.Xml.Linq;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.DataProtection.KeyManagement;
using Microsoft.AspNetCore.DataProtection.Repositories;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Negosyo.API.Configuration;
using Negosyo.Domain.Exceptions;
using Negosyo.Service.Service;

var checks = 0;
void Check(bool condition, string description)
{
    if (!condition)
        throw new Exception(description);
    checks++;
    Console.WriteLine("PASS " + description);
}

ValidationChecks.Run(Check);

foreach (var method in new[] { "Cash", "GCash", "Bank transfer", "Credit card", "Debit card" })
    Check(Negosyo.Domain.Rules.Ledger.Method(method) == method, "Payment method accepted: " + method);
try
{
    Negosyo.Domain.Rules.Ledger.Method("Unsupported card");
    throw new Exception("An unsupported payment method was accepted.");
}
catch (RuleException)
{
    Check(true, "Unsupported payment methods remain rejected");
}

var configuration = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
{
    ["Mail:Provider"] = "Mailjet",
    ["Mail:From"] = "sender@example.test",
    ["Mail:ApiKey"] = "test-public",
    ["Mail:ApiSecret"] = "test-secret"
}).Build();
var handler = new FakeHandler();
var reminderTemplate = DueReminderEmail.Create(new Negosyo.Domain.ViewModel.DueReminderViewModel
{
    BusinessName = "Store <script>alert(1)</script>", CustomerName = "Ana & Ben", BalanceCents = 12550,
    DueDate = new DateOnly(2026, 10, 5), DaysBeforeDue = 3
});
Check(reminderTemplate.Text.Contains("PHP 125.50") && reminderTemplate.Text.Contains("due in 3 days")
    && reminderTemplate.Html.Contains("&lt;script&gt;") && !reminderTemplate.Html.Contains("<script>")
    && reminderTemplate.Html.Contains("Ana &amp; Ben"), "Reminder template escapes customer/business names and includes exact balance and timing");
var mail = new MailService(configuration, new TestEnvironment(), new FakeFactory(handler));
var previewDirectory = Environment.GetEnvironmentVariable("TEST_EMAIL_PREVIEW_DIRECTORY");
foreach (var action in new[] { "verify", "reset" })
{
    var link = "https://beta.example.test/?action=" + action + "&email=test%40example.test&token=sample%2Btoken%3D";
    var template = AccountEmail.Create(action, link);
    var encodedLink = WebUtility.HtmlEncode(link);
    Check(System.Text.RegularExpressions.Regex.Matches(template.Html, "href=\"" + System.Text.RegularExpressions.Regex.Escape(encodedLink) + "\"").Count == 2,
        action + " email button and fallback link preserve the encoded action URL");
    Check(template.Text.Contains(link) && template.Html.Contains(action == "verify" ? "Verify my email" : "Reset my password"),
        action + " email includes an action-specific button and plain-text fallback");
    await mail.Send("recipient@example.test", "Account email", template.Text, template.Html);
    using var payload = JsonDocument.Parse(handler.Body!);
    var message = payload.RootElement.GetProperty("Messages")[0];
    Check(message.GetProperty("HTMLPart").GetString() == template.Html && message.GetProperty("TextPart").GetString() == template.Text
        && message.GetProperty("TrackClicks").GetString() == "disabled" && message.GetProperty("TrackOpens").GetString() == "disabled",
        action + " email sends HTML and text without tracking redirects or pixels");
    if (previewDirectory != null)
    {
        Directory.CreateDirectory(previewDirectory);
        await File.WriteAllTextAsync(Path.Combine(previewDirectory, action + ".html"), template.Html);
    }
}
var escapedTemplate = AccountEmail.Create("verify", "https://beta.example.test/?token=\"<test>&value=1");
Check(!escapedTemplate.Html.Contains("href=\"https://beta.example.test/?token=\"<")
    && escapedTemplate.Html.Contains("&quot;&lt;test&gt;&amp;value=1"), "Account links are HTML encoded to prevent attribute injection");
await mail.Send("recipient@example.test", "Verify your account", "https://beta.example.test/?token=private-test-token");
Check(handler.Uri == "https://api.mailjet.com/v3.1/send" && handler.Method == HttpMethod.Post,
    "Mailjet sends through the fixed HTTPS endpoint");
Check(handler.Authorization == "Basic " + Convert.ToBase64String(System.Text.Encoding.UTF8.GetBytes("test-public:test-secret")),
    "Mailjet uses API credentials rather than mailbox credentials");
using (var body = JsonDocument.Parse(handler.Body!))
    Check(body.RootElement.GetProperty("Messages")[0].GetProperty("TextPart").GetString()!.Contains("private-test-token"),
        "Verification link reaches the transactional email payload");
foreach (var failure in new[] { "http", "message", "malformed", "timeout" })
{
    handler.Failure = failure;
    try
    { await mail.Send("recipient@example.test", "Verify", "private-test-token"); throw new Exception("Expected email failure"); }
    catch (RuleException error)
    {
        Check(error.Status == 503 && !error.Message.Contains("private-test-token") && !error.Message.Contains("test-secret"),
            "Email " + failure + " failure returns a safe service-unavailable error");
    }
}

var certificatePath = Path.Combine(Path.GetTempPath(), "negosyo-key-test-" + Guid.NewGuid() + ".json");
try
{
    HostingConfiguration.CreateKeyCertificate(certificatePath);
    using var certificateJson = JsonDocument.Parse(File.ReadAllText(certificatePath));
    var base64 = certificateJson.RootElement.GetProperty("DataProtection__CertificateBase64").GetString()!;
    using var certificate = HostingConfiguration.LoadCertificate(base64);
    Check(certificate.HasPrivateKey, "Generated key certificate can be loaded with its private key");
    try
    { HostingConfiguration.CreateKeyCertificate(certificatePath); throw new Exception("Expected overwrite rejection"); }
    catch (IOException) { Check(true, "Certificate command refuses to overwrite an existing secret"); }

    var values = new Dictionary<string, string?>
    {
        ["PublicOrigin"] = "https://beta.example.test",
        ["AllowedHosts"] = "beta.example.test",
        ["Database:Provider"] = "MySql",
        ["ConnectionStrings:Default"] = "Server=db.example.test;User ID=app;SslMode=VerifyFull",
        ["Mail:Provider"] = "Mailjet",
        ["Mail:From"] = "sender@example.test",
        ["Mail:ApiKey"] = "test-public",
        ["Mail:ApiSecret"] = "test-secret",
        ["DataProtection:Storage"] = "Database",
        ["DataProtection:CertificateBase64"] = base64,
        ["DataProtection:ApplicationName"] = "NegosyoTracker.Test",
        ["Security:KnownNetworks:0"] = "192.0.2.0/24"
    };
    WebApplicationBuilder Builder(Dictionary<string, string?> settings)
    {
        var builder = WebApplication.CreateBuilder(new WebApplicationOptions { EnvironmentName = "Production" });
        builder.Configuration.Sources.Clear();
        builder.Configuration.AddInMemoryCollection(settings);
        return builder;
    }
    Builder(values).ValidateHosting();
    Check(true, "Complete production settings pass validation");
    var renderSettings = new Dictionary<string, string?>(values)
    {
        ["Security:ProxyMode"] = "RenderEdge",
        ["RENDER"] = "true",
        ["RENDER_SERVICE_TYPE"] = "web",
        ["RENDER_EXTERNAL_HOSTNAME"] = "beta.onrender.com",
        ["PublicOrigin"] = "https://beta.onrender.com",
        ["AllowedHosts"] = "beta.onrender.com"
    };
    renderSettings.Remove("Security:KnownNetworks:0");
    Builder(renderSettings).ValidateHosting();
    Check(true, "Render edge mode accepts a matching Render web service without guessed proxy ranges");
    foreach (var invalid in new[] { ("RENDER", "false"), ("RENDER_SERVICE_TYPE", "pserv"),
        ("RENDER_EXTERNAL_HOSTNAME", "other.onrender.com"), ("Security:KnownNetworks:0", "10.0.0.0/8") })
    {
        var changed = new Dictionary<string, string?>(renderSettings) { [invalid.Item1] = invalid.Item2 };
        try
        { Builder(changed).ValidateHosting(); throw new Exception("Expected Render mode rejection"); }
        catch (InvalidOperationException) { Check(true, "Render mode rejects invalid " + invalid.Item1); }
    }
    var edgeRequest = new DefaultHttpContext();
    edgeRequest.Connection.RemoteIpAddress = IPAddress.Parse("192.0.2.10");
    edgeRequest.Request.Headers["X-Forwarded-For"] = "203.0.113.20";
    edgeRequest.Request.Headers["X-Forwarded-Proto"] = "http";
    await Negosyo.API.Middleware.RequestPipeline.ApplyRenderEdge(edgeRequest, _ => Task.CompletedTask);
    Check(edgeRequest.Request.IsHttps && edgeRequest.Connection.RemoteIpAddress!.ToString() == "192.0.2.10",
        "Render edge scheme uses the platform TLS contract and does not trust forwarded client headers");
    var edgeBudget = ApiSecurityConfiguration.Address(edgeRequest);
    edgeRequest.Request.Headers["X-Forwarded-For"] = "198.51.100.20";
    edgeRequest.Connection.RemoteIpAddress = IPAddress.Parse("192.0.2.11");
    Check(edgeBudget == "render-edge-shared" && ApiSecurityConfiguration.Address(edgeRequest) == edgeBudget,
        "Changing forwarded headers or edge peers cannot bypass the shared anonymous request budget");
    var proxyBuilder = Builder(values);
    proxyBuilder.AddApiProtection();
    using (var provider = proxyBuilder.Services.BuildServiceProvider())
    {
        var middleware = new ForwardedHeadersMiddleware(_ => Task.CompletedTask,
            provider.GetRequiredService<ILoggerFactory>(), provider.GetRequiredService<IOptions<ForwardedHeadersOptions>>());
        foreach (var trusted in new[] { true, false })
        {
            var context = new DefaultHttpContext();
            context.Request.Scheme = "http";
            context.Connection.RemoteIpAddress = IPAddress.Parse(trusted ? "192.0.2.10" : "198.51.100.10");
            context.Request.Headers["X-Forwarded-Proto"] = "https";
            context.Request.Headers["X-Forwarded-For"] = "203.0.113.20";
            await middleware.Invoke(context);
            Check(trusted ? context.Request.Scheme == "https" && context.Connection.RemoteIpAddress!.ToString() == "203.0.113.20"
                : context.Request.Scheme == "http" && context.Connection.RemoteIpAddress!.ToString() == "198.51.100.10",
                trusted ? "Trusted proxy CIDR supplies HTTPS scheme and client IP" : "An untrusted peer cannot spoof the HTTPS scheme or client IP");
        }
    }
    var unsafeNetwork = new Dictionary<string, string?>(values) { ["Security:KnownNetworks:0"] = "0.0.0.0/0" };
    var unsafeBuilder = Builder(unsafeNetwork);
    unsafeBuilder.AddApiProtection();
    using (var provider = unsafeBuilder.Services.BuildServiceProvider())
    {
        try
        { _ = provider.GetRequiredService<IOptions<ForwardedHeadersOptions>>().Value; throw new Exception("Expected network rejection"); }
        catch (InvalidOperationException) { Check(true, "Proxy configuration rejects a network that trusts every peer"); }
    }
    foreach (var invalid in new[] {
        ("PublicOrigin", "http://beta.example.test"), ("AllowedHosts", "*"),
        ("Database:Initialize", "true"), ("ConnectionStrings:Default", "Server=db.example.test;SslMode=None"),
        ("Mail:ApiSecret", ""), ("DataProtection:Storage", "File"), ("Security:KnownNetworks:0", "") })
    {
        var changed = new Dictionary<string, string?>(values) { [invalid.Item1] = invalid.Item2 };
        try
        {
            var builder = Builder(changed);
            builder.ValidateHosting();
            // Empty configuration entries must not count as a trusted proxy.
            throw new Exception("Expected configuration rejection: " + invalid.Item1);
        }
        catch (InvalidOperationException) { Check(true, "Production rejects invalid " + invalid.Item1); }
    }

    var repository = new MemoryKeys();
    ServiceProvider Provider(string applicationName)
    {
        var settings = new Dictionary<string, string?>(values) { ["DataProtection:ApplicationName"] = applicationName };
        var builder = Builder(settings);
        builder.AddPersistentKeys();
        // Exercise the same encryption configuration without connecting to a real database.
        builder.Services.Configure<KeyManagementOptions>(options => options.XmlRepository = repository);
        return builder.Services.BuildServiceProvider();
    }
    string protectedValue;
    using (var provider = Provider("NegosyoTracker.Test"))
        protectedValue = provider.GetRequiredService<IDataProtectionProvider>().CreateProtector("cookie").Protect("session-value");
    Check(repository.Elements.Any(element => element.Descendants().Any(node => node.Name.LocalName == "encryptedSecret"))
        && !repository.Elements.Any(element => element.Descendants().Any(node => node.Name.LocalName == "masterKey")),
        "Persisted key material is encrypted with the certificate");
    using (var provider = Provider("NegosyoTracker.Test"))
        Check(provider.GetRequiredService<IDataProtectionProvider>().CreateProtector("cookie").Unprotect(protectedValue) == "session-value",
            "A recreated application decrypts the previous session with the same key store and certificate");
    using (var provider = Provider("Different.Application"))
    {
        try
        { provider.GetRequiredService<IDataProtectionProvider>().CreateProtector("cookie").Unprotect(protectedValue); throw new Exception("Expected isolation"); }
        catch (System.Security.Cryptography.CryptographicException) { Check(true, "Application names isolate protected sessions"); }
    }
}
finally { File.Delete(certificatePath); }
await ReminderChecks.Run(Check);
Console.WriteLine($"Completed {checks} hosting checks. MySQL persistence and real email delivery require the hosted smoke checks.");

sealed class FakeHandler : HttpMessageHandler
{
    public string? Failure, Uri, Authorization, Body;
    public HttpMethod? Method;
    protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
    {
        Uri = request.RequestUri!.ToString();
        Method = request.Method;
        Authorization = request.Headers.Authorization!.ToString();
        Body = await request.Content!.ReadAsStringAsync(cancellationToken);
        if (Failure == "timeout")
            throw new TaskCanceledException();
        return new HttpResponseMessage(Failure == "http" ? HttpStatusCode.TooManyRequests : HttpStatusCode.OK)
        {
            Content = new StringContent(Failure == "malformed" ? "not-json private-test-token"
                : Failure == "message" ? "{\"Messages\":[{\"Status\":\"error\",\"ErrorMessage\":\"private-test-token\"}]}"
                : "{\"Messages\":[{\"Status\":\"success\"}]}")
        };
    }
}
sealed class FakeFactory(FakeHandler handler) : IHttpClientFactory
{
    public HttpClient CreateClient(string name) => new(handler, disposeHandler: false);
}
sealed class TestEnvironment : IWebHostEnvironment
{
    public string EnvironmentName { get; set; } = "Production";
    public string ApplicationName { get; set; } = "HostingChecks";
    public string ContentRootPath { get; set; } = ".";
    public string WebRootPath { get; set; } = ".";
    public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    public IFileProvider WebRootFileProvider { get; set; } = new NullFileProvider();
}
sealed class MemoryKeys : IXmlRepository
{
    public List<XElement> Elements { get; } = [];
    public IReadOnlyCollection<XElement> GetAllElements() => Elements.Select(element => new XElement(element)).ToArray();
    public void StoreElement(XElement element, string friendlyName) => Elements.Add(new XElement(element));
}
