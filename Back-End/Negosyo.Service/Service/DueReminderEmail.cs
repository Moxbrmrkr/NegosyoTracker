using System.Globalization;
using System.Net;

namespace Negosyo.Service.Service;

public sealed record DueReminderEmail(string Subject, string Text, string Html)
{
    public static DueReminderEmail Create(DueReminderViewModel reminder)
    {
        var date = reminder.DueDate.ToString("MMMM d, yyyy", CultureInfo.GetCultureInfo("en-PH"));
        var amount = (reminder.BalanceCents / 100m).ToString("N2", CultureInfo.GetCultureInfo("en-PH"));
        var timing = reminder.DaysBeforeDue switch
        {
            0 => "due today",
            > 0 => $"due in {reminder.DaysBeforeDue} days",
            _ => $"{-reminder.DaysBeforeDue} days overdue"
        };
        var subjectBusiness = reminder.BusinessName.Replace('\r', ' ').Replace('\n', ' ');
        var subject = $"Payment reminder from {subjectBusiness}: {timing}";
        var text = $"Hi {reminder.CustomerName},\n\nThis is a friendly reminder from {reminder.BusinessName}.\n"
            + $"Your remaining balance of PHP {amount} is {timing}. Due date: {date}.\n\n"
            + "This amount reflects payments recorded when this reminder was prepared. If you have already paid, please contact the business to confirm your payment.\n\n"
            + "To stop these reminders or ask about your balance, contact the business directly.\n\nSent using Negosyo Tracker.";
        static string Safe(string value) => WebUtility.HtmlEncode(value);
        var html = $"""
            <!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
            <body style="margin:0;background:#f3f6f5;color:#172c26;font-family:Arial,Helvetica,sans-serif;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border-top:4px solid #126b53;">
            <tr><td style="padding:28px 24px;">
            <p style="color:#126b53;font-weight:bold;">{Safe(reminder.BusinessName)}</p>
            <h1 style="font-size:24px;">A friendly payment reminder</h1>
            <p style="line-height:1.6;">Hi {Safe(reminder.CustomerName)}, your balance is {timing}.</p>
            <table role="presentation" width="100%" style="background:#f3f6f5;padding:16px;"><tr><td>Remaining balance</td><td align="right"><strong>PHP {amount}</strong></td></tr>
            <tr><td style="padding-top:12px;">Due date</td><td align="right" style="padding-top:12px;">{date}</td></tr></table>
            <p style="font-size:14px;line-height:1.6;color:#5d6c65;">This amount reflects payments recorded when this reminder was prepared. If you have already paid, please contact the business to confirm your payment.</p>
            <p style="font-size:13px;line-height:1.6;color:#5d6c65;">To stop these reminders or ask about your balance, contact the business directly.</p>
            <p style="font-size:12px;color:#5d6c65;">Sent using Negosyo Tracker</p>
            </td></tr></table></td></tr></table></body></html>
            """;
        return new(subject, text, html);
    }
}
