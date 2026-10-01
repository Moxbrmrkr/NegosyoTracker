using Microsoft.AspNetCore.Antiforgery;
using Microsoft.EntityFrameworkCore;

namespace Negosyo.API.Middleware;

public static class RequestPipeline
{
    public static void UseNegosyoRequestPipeline(this WebApplication app)
    {
        if (!app.Environment.IsDevelopment())
        {
            app.UseHsts();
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
                    error = e.Message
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
        app.UseAuthorization();
        app.UseRateLimiter();
        app.Use(async (context, next) =>
        {
            if (context.Request.Path.StartsWithSegments("/api") && context.Request.Method is "POST" or "PUT" or "DELETE" or "PATCH")
                await context.RequestServices.GetRequiredService<IAntiforgery>().ValidateRequestAsync(context);
            await next();
        });

    }
}
