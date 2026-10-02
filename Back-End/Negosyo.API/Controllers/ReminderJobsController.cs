using System.Security.Cryptography;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Negosyo.API.Controllers;

// Only this server-to-server endpoint bypasses cookie CSRF. It requires a separate secret header.
[AttributeUsage(AttributeTargets.Method)]
public sealed class DueReminderJobAttribute : Attribute { }

[ApiController]
[Route("api/jobs/due-reminders")]
public class ReminderJobsController(IConfiguration configuration, DueReminderService reminders) : ControllerBase
{
    private static readonly SemaphoreSlim Gate = new(1, 1);

    [HttpPost]
    [AllowAnonymous]
    [DueReminderJob]
    public async Task<IActionResult> Run()
    {
        if (!configuration.GetValue<bool>("Reminders:Enabled")) return NotFound();
        var secret = configuration["Reminders:JobSecret"];
        var supplied = Request.Headers["X-Reminder-Key"].ToString();
        var expectedBytes = new byte[32];
        var suppliedBytes = new byte[32];
        if (string.IsNullOrEmpty(secret) || supplied.Length > 512
            || !Convert.TryFromBase64String(secret, expectedBytes, out var expectedLength) || expectedLength != 32
            || !Convert.TryFromBase64String(supplied, suppliedBytes, out var suppliedLength) || suppliedLength != 32
            || !CryptographicOperations.FixedTimeEquals(expectedBytes, suppliedBytes))
            return Unauthorized();
        if (!await Gate.WaitAsync(0)) return StatusCode(409, new { error = "A reminder job is already running." });
        try
        {
            var result = await reminders.RunAsync();
            return result.Uncertain > 0 ? StatusCode(503, result) : Ok(result);
        }
        finally { Gate.Release(); }
    }
}
