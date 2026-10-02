using System.Globalization;
using System.Net;
using System.Security.Claims;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.HttpOverrides;

namespace Negosyo.API.Configuration;

public static class ApiSecurityConfiguration
{
    public const int MaxBodyBytes = 64 * 1024;

    public static void AddApiProtection(this WebApplicationBuilder builder)
    {
        builder.WebHost.ConfigureKestrel(options =>
        {
            options.Limits.MaxRequestBodySize = MaxBodyBytes;
            options.Limits.MaxRequestHeadersTotalSize = 16 * 1024;
            options.Limits.RequestHeadersTimeout = TimeSpan.FromSeconds(15);
        });
        builder.Services.Configure<IISServerOptions>(options => options.MaxRequestBodySize = MaxBodyBytes);

        builder.Services.Configure<ForwardedHeadersOptions>(options =>
        {
            options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
            options.ForwardLimit = 1;
            options.KnownNetworks.Clear();
            options.KnownProxies.Clear();
            // No proxy is trusted unless the operator explicitly configures its address.
            foreach (var address in builder.Configuration.GetSection("Security:KnownProxies").Get<string[]>() ?? [])
                options.KnownProxies.Add(IPAddress.Parse(address));
            foreach (var cidr in builder.Configuration.GetSection("Security:KnownNetworks").Get<string[]>() ?? [])
            {
                var network = System.Net.IPNetwork.Parse(cidr);
                if (network.PrefixLength == 0)
                    throw new InvalidOperationException("Do not trust all networks for forwarded headers.");
                options.KnownNetworks.Add(new Microsoft.AspNetCore.HttpOverrides.IPNetwork(network.BaseAddress, network.PrefixLength));
            }
        });

        int Limit(string name, int fallback)
        {
            var value = builder.Configuration.GetValue<int?>("Security:RateLimits:" + name) ?? fallback;
            if (value < 1 || value > 10000)
                throw new InvalidOperationException("API rate limits must be between 1 and 10000 requests per minute.");
            return value;
        }
        var ipLimit = Limit("PerIp", 300);
        var accountLimit = Limit("PerAccount", 240);
        var writeLimit = Limit("Writes", 60);
        var reportLimit = Limit("Reports", 20);
        var authLimit = Limit("Authentication", 15);

        builder.Services.AddRateLimiter(options =>
        {
            options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
            options.OnRejected = async (context, cancellationToken) =>
            {
                var seconds = context.Lease.TryGetMetadata(MetadataName.RetryAfter, out var retryAfter)
                    ? Math.Max(1, (int)Math.Ceiling(retryAfter.TotalSeconds)) : 60;
                context.HttpContext.Response.Headers.RetryAfter = seconds.ToString(CultureInfo.InvariantCulture);
                await context.HttpContext.Response.WriteAsJsonAsync(
                    new ErrorViewModel { Error = "Too many requests. Please wait before trying again." }, cancellationToken);
            };
            options.GlobalLimiter = PartitionedRateLimiter.CreateChained(
                PartitionedRateLimiter.Create<HttpContext, string>(context =>
                    ApiPartition(context, "ip:" + Address(context), ipLimit)),
                PartitionedRateLimiter.Create<HttpContext, string>(context =>
                    ApiPartition(context, "account:" + Caller(context), accountLimit)),
                PartitionedRateLimiter.Create<HttpContext, string>(context =>
                {
                    if (!context.Request.Path.StartsWithSegments("/api"))
                        return RateLimitPartition.GetNoLimiter("static");
                    var report = context.Request.Path.StartsWithSegments("/api/reports") || context.Request.Path.StartsWithSegments("/api/export");
                    var write = context.Request.Method is "POST" or "PUT" or "PATCH" or "DELETE";
                    return report ? Window("report:" + Caller(context), reportLimit)
                        : write ? Window("write:" + Caller(context), writeLimit)
                        : RateLimitPartition.GetNoLimiter("read");
                }));
            options.AddPolicy("auth", context => Window("auth:" + Address(context), authLimit));
        });
    }

    public static string Address(HttpContext context) => context.Items["Negosyo.RenderEdge"] is true
        ? "render-edge-shared" : context.Connection.RemoteIpAddress?.ToString() ?? "unknown";
    private static string Caller(HttpContext context) => context.User.FindFirstValue(ClaimTypes.NameIdentifier) is { } id
        ? "user:" + id : "ip:" + Address(context);
    private static RateLimitPartition<string> ApiPartition(HttpContext context, string key, int limit) =>
        context.Request.Path.StartsWithSegments("/api") ? Window(key, limit) : RateLimitPartition.GetNoLimiter("static");
    private static RateLimitPartition<string> Window(string key, int limit) =>
        RateLimitPartition.GetFixedWindowLimiter(key, _ => new FixedWindowRateLimiterOptions
        {
            PermitLimit = limit,
            Window = TimeSpan.FromMinutes(1),
            QueueLimit = 0,
            AutoReplenishment = true
        });
}
