using Microsoft.AspNetCore.Antiforgery;
using Microsoft.EntityFrameworkCore;

namespace Negosyo.API.Middleware;

public static class RequestPipeline
{
    public static void UseNegosyoRequestPipeline(this WebApplication app)
    {
        var trustedProxies = app.Configuration.GetSection("Security:KnownProxies").Get<string[]>() ?? [];
        var trustedNetworks = app.Configuration.GetSection("Security:KnownNetworks").Get<string[]>() ?? [];
        var renderEdge = app.Configuration["Security:ProxyMode"] == "RenderEdge";
        if (renderEdge)
        {
            if (app.Environment.IsDevelopment())
                throw new InvalidOperationException("RenderEdge mode cannot run on a development server.");
            app.Use(ApplyRenderEdge);
        }
        else if (trustedProxies.Length > 0 || trustedNetworks.Length > 0)
            app.UseForwardedHeaders();

        if (!app.Environment.IsDevelopment())
        {
            app.UseHsts();
            if (!renderEdge)
                app.UseHttpsRedirection();
        }
        app.Use(async (context, next) =>
        {
            context.Response.Headers["X-Content-Type-Options"] = "nosniff";
            context.Response.Headers["Referrer-Policy"] = "same-origin";
            context.Response.Headers["Content-Security-Policy"] = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'";
            if (context.Request.Path.StartsWithSegments("/api"))
                context.Response.Headers.CacheControl = "no-store";
            try
            {
                await next();
            }
            catch (RuleException e)
            {
                context.Response.StatusCode = e.Status;
                await context.Response.WriteAsJsonAsync(new {
                    error = e.Message,
                    errors = e.Fields
                });
            }
            catch (BadHttpRequestException e)
            {
                context.Response.StatusCode = e.StatusCode;
                await context.Response.WriteAsJsonAsync(new ErrorViewModel
                {
                    Error = e.StatusCode == 413 ? "Request is too large. Maximum size is 64 KB." : "Invalid HTTP request."
                });
            }
            catch (AntiforgeryValidationException)
            {
                context.Response.StatusCode = 400;
                await context.Response.WriteAsJsonAsync(new {
                    error = "Session changed. Refresh and try again."
                });
            }
            catch (DbUpdateException e)
            {
                app.Logger.LogError(e, "Database write failed");
                context.Response.StatusCode = 409;
                await context.Response.WriteAsJsonAsync(new {
                    error = "This record changed. Refresh and try again."
                });
            }
            catch (Exception e)
            {
                app.Logger.LogError(e, "Request failed");
                context.Response.StatusCode = 500;
                await context.Response.WriteAsJsonAsync(new {
                    error = "Something went wrong. Your entry was not confirmed; please try again."
                });
            }
        });
        app.UseDefaultFiles();
        app.UseStaticFiles();
        app.UseRouting();
        app.UseAuthentication();
        app.UseRateLimiter();
        app.UseAuthorization();
        app.Use(async (context, next) =>
        {
            if (context.Request.Path.StartsWithSegments("/api") && context.Request.ContentLength > Negosyo.API.Configuration.ApiSecurityConfiguration.MaxBodyBytes)
            {
                context.Response.StatusCode = 413;
                await context.Response.WriteAsJsonAsync(new ErrorViewModel { Error = "Request is too large. Maximum size is 64 KB." });
                return;
            }
            if (context.Request.Path.StartsWithSegments("/api") && (context.Request.Method is "POST" or "PUT" or "DELETE" or "PATCH")
                && context.GetEndpoint()?.Metadata.GetMetadata<Negosyo.API.Controllers.DueReminderJobAttribute>() == null)
                await context.RequestServices.GetRequiredService<IAntiforgery>().ValidateRequestAsync(context);
            await next();
        });

    }

    public static Task ApplyRenderEdge(HttpContext context, RequestDelegate next)
    {
        // Render redirects public HTTP to HTTPS and terminates TLS before this hop.
        // Do not read any client-supplied forwarding headers or claim a real client IP.
        context.Request.Scheme = "https";
        context.Items["Negosyo.RenderEdge"] = true;
        return next(context);
    }
}
