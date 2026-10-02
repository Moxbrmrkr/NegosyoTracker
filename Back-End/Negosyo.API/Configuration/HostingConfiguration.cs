using System.Security.Cryptography;
using System.Security.Cryptography.X509Certificates;
using System.Text.Json;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.DataProtection.KeyManagement;
using MySqlConnector;
using Negosyo.API.Security;

namespace Negosyo.API.Configuration;

public static class HostingConfiguration
{
    public static void ValidateHosting(this WebApplicationBuilder builder)
    {
        if (builder.Environment.IsDevelopment())
            return;
        var config = builder.Configuration;
        if (!Uri.TryCreate(config["PublicOrigin"], UriKind.Absolute, out var origin)
            || origin.Scheme != "https" || origin.UserInfo.Length > 0
            || origin.AbsolutePath != "/" || origin.Query.Length > 0 || origin.Fragment.Length > 0)
            throw new InvalidOperationException("PublicOrigin must be the public HTTPS origin without a path.");

        var hosts = (config["AllowedHosts"] ?? "").Split(';', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
        if (hosts.Length == 0 || hosts.Any(host => host.Contains('*'))
            || !hosts.Contains(origin.Host, StringComparer.OrdinalIgnoreCase))
            throw new InvalidOperationException("AllowedHosts must explicitly include the PublicOrigin hostname.");

        if (config.GetValue<bool>("Database:Initialize"))
            throw new InvalidOperationException("Initialize the hosted database separately before starting the app.");
        var connection = new MySqlConnectionStringBuilder(config.GetConnectionString("Default")
            ?? throw new InvalidOperationException("ConnectionStrings:Default is required."));
        if (connection.SslMode != MySqlSslMode.VerifyFull)
            throw new InvalidOperationException("Hosted MySQL requires SslMode=VerifyFull and its trusted CA certificate.");

        if (config["Mail:Provider"] != "Mailjet"
            || string.IsNullOrWhiteSpace(config["Mail:ApiKey"])
            || string.IsNullOrWhiteSpace(config["Mail:ApiSecret"])
            || !System.Net.Mail.MailAddress.TryCreate(config["Mail:From"], out _))
            throw new InvalidOperationException("Configure Mailjet credentials and a verified Mail:From address for hosted email.");

        if (config["DataProtection:Storage"] != "Database")
            throw new InvalidOperationException("Hosted beta authentication keys must use Database storage.");
        var renderEdge = config["Security:ProxyMode"] == "RenderEdge";
        if (renderEdge)
        {
            if (config["RENDER"] != "true" || config["RENDER_SERVICE_TYPE"] != "web"
                || !string.Equals(origin.Host, config["RENDER_EXTERNAL_HOSTNAME"], StringComparison.OrdinalIgnoreCase)
                || !origin.Host.EndsWith(".onrender.com", StringComparison.OrdinalIgnoreCase))
                throw new InvalidOperationException("RenderEdge mode requires a Render web service and its exact public onrender.com hostname.");
            if ((config.GetSection("Security:KnownProxies").Get<string[]>() ?? []).Length > 0
                || (config.GetSection("Security:KnownNetworks").Get<string[]>() ?? []).Length > 0)
                throw new InvalidOperationException("RenderEdge mode ignores forwarded headers; remove KnownProxies and KnownNetworks settings.");
        }
        else if (!(config.GetSection("Security:KnownProxies").Get<string[]>() ?? []).Any(value => !string.IsNullOrWhiteSpace(value))
            && !(config.GetSection("Security:KnownNetworks").Get<string[]>() ?? []).Any(value => !string.IsNullOrWhiteSpace(value)))
            throw new InvalidOperationException("Configure the hosting reverse proxy's trusted IP address or CIDR before starting.");
        builder.Services.AddHttpsRedirection(options => options.HttpsPort = 443);
    }

    public static void AddPersistentKeys(this WebApplicationBuilder builder)
    {
        var config = builder.Configuration;
        var protection = builder.Services.AddDataProtection()
            .SetApplicationName(config["DataProtection:ApplicationName"] ?? "NegosyoTracker.IdentityInt.v1");
        if (config["DataProtection:Storage"] == "Database")
        {
            if (config["Database:Provider"] != "MySql")
                throw new InvalidOperationException("Database key storage requires MySQL.");
            var certificate = LoadCertificate(config["DataProtection:CertificateBase64"]);
            protection.ProtectKeysWithCertificate(certificate);
            builder.Services.Configure<KeyManagementOptions>(options =>
                options.XmlRepository = new MySqlKeyRepository(config.GetConnectionString("Default")!));
        }
        else
        {
            protection.PersistKeysToFileSystem(new DirectoryInfo(
                Path.Combine(builder.Environment.ContentRootPath, ".runtime", "keys")));
        }
    }

    public static X509Certificate2 LoadCertificate(string? base64)
    {
        if (string.IsNullOrWhiteSpace(base64))
            throw new InvalidOperationException("DataProtection:CertificateBase64 is required for database key encryption.");
        var certificate = new X509Certificate2(Convert.FromBase64String(base64), (string?)null,
            X509KeyStorageFlags.EphemeralKeySet);
        if (!certificate.HasPrivateKey || certificate.NotAfter.ToUniversalTime() <= DateTime.UtcNow)
        {
            certificate.Dispose();
            throw new InvalidOperationException("The key encryption certificate needs a private key and must not be expired.");
        }
        return certificate;
    }

    public static void CreateKeyCertificate(string path)
    {
        using var rsa = RSA.Create(3072);
        var request = new CertificateRequest("CN=NegosyoTracker beta key encryption", rsa,
            HashAlgorithmName.SHA256, RSASignaturePadding.Pkcs1);
        using var certificate = request.CreateSelfSigned(DateTimeOffset.UtcNow.AddMinutes(-5), DateTimeOffset.UtcNow.AddYears(5));
        var fullPath = Path.GetFullPath(path);
        Directory.CreateDirectory(Path.GetDirectoryName(fullPath)!);
        using var output = new FileStream(fullPath, FileMode.CreateNew, FileAccess.Write, FileShare.None);
        JsonSerializer.Serialize(output, new {
            DataProtection__CertificateBase64 = Convert.ToBase64String(certificate.Export(X509ContentType.Pfx))
        });
        if (!OperatingSystem.IsWindows())
            File.SetUnixFileMode(fullPath, UnixFileMode.UserRead | UnixFileMode.UserWrite);
        Console.WriteLine("Private key encryption certificate saved. Keep it outside Git and back it up securely.");
    }
}
