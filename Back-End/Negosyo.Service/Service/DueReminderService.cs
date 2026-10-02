using System.Diagnostics;
using Microsoft.Extensions.Logging;

namespace Negosyo.Service.Service;

public sealed record DueReminderRunResult(int Sent, int Uncertain, int Skipped, bool MorePending);

public class DueReminderService(IReminderRepository repository, IMailService mail, ILogger<DueReminderService> logger)
{
    public async Task<DueReminderRunResult> RunAsync()
    {
        if (!mail.Available)
            throw new RuleException("Email delivery is not configured.", 503);
        var today = Ledger.Today;
        var clock = Stopwatch.StartNew();
        var candidates = await repository.GetCandidatesAsync(today, 10);
        var sent = 0;
        var uncertain = 0;
        var skipped = 0;
        foreach (var candidate in candidates)
        {
            // Keep HTTP job runs bounded. Further calls pick up remaining, unclaimed customers.
            if (clock.Elapsed > TimeSpan.FromSeconds(20)) break;
            var claim = await repository.TryClaimAsync(candidate, today);
            if (claim == null) { skipped++; continue; }
            var accepted = false;
            try
            {
                var email = DueReminderEmail.Create(claim.Value.Reminder);
                await mail.Send(claim.Value.Reminder.Email, email.Subject, email.Text, email.Html);
                accepted = true;
                sent++;
            }
            catch (Exception)
            {
                // A provider timeout can occur after acceptance. Never automatically resend an ambiguous delivery.
                logger.LogWarning("Reminder attempt {ReminderId} needs delivery review", claim.Value.Id);
                uncertain++;
            }
            await repository.CompleteAsync(claim.Value.Id, accepted);
            if (!accepted) break;
        }
        var more = (await repository.GetCandidatesAsync(today, 1)).Count > 0;
        return new(sent, uncertain, skipped, more);
    }
}
