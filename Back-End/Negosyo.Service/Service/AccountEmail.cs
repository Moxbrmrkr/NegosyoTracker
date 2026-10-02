using System.Net;

namespace Negosyo.Service.Service;

public sealed record AccountEmail(string Text, string Html)
{
    public static AccountEmail Create(string action, string link)
    {
        if (!Uri.TryCreate(link, UriKind.Absolute, out var uri) || (uri.Scheme != "https" && uri.Scheme != "http"))
            throw new ArgumentException("An absolute HTTP or HTTPS account link is required.", nameof(link));
        var (title, description, button, reminder) = action switch
        {
            "verify" => ("Verify your email address", "Welcome to Negosyo Tracker! Confirm your email address to start keeping track of your business.", "Verify my email", "If you did not create this account, you can ignore this email."),
            "reset" => ("Reset your password", "We received a request to reset your Negosyo Tracker password. Use the button below to choose a new password.", "Reset my password", "If you did not request a password reset, you can ignore this email. Your password will stay the same."),
            _ => throw new ArgumentException("Unknown account email action.", nameof(action))
        };
        var safeLink = WebUtility.HtmlEncode(link);
        var text = $"Negosyo Tracker\n\n{title}\n\n{description}\n\n{button}:\n{link}\n\n{reminder}\n\nThe Negosyo Tracker team";
        var html = $"""
            <!doctype html>
            <html lang="en">
            <head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>{title}</title></head>
            <body style="margin:0;padding:0;background-color:#f3f6f5;color:#172c26;font-family:Arial,Helvetica,sans-serif;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f3f6f5;">
                <tr><td align="center" style="padding:24px 12px;">
                  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background-color:#ffffff;border-top:4px solid #126b53;">
                    <tr><td align="center" style="padding:32px 24px 20px;">
                      <span style="display:inline-block;background-color:#126b53;color:#ffffff;border-radius:10px;padding:10px 14px;font-size:24px;font-weight:bold;">N</span>
                      <p style="margin:12px 0 0;font-size:20px;font-weight:bold;color:#172c26;">Negosyo Tracker</p>
                    </td></tr>
                    <tr><td align="center" style="padding:8px 24px 0;">
                      <h1 style="margin:0;font-size:24px;line-height:1.3;color:#172c26;">{title}</h1>
                      <p style="margin:20px 0 0;font-size:16px;line-height:1.6;color:#5d6c65;">{description}</p>
                    </td></tr>
                    <tr><td align="center" style="padding:28px 24px;">
                      <table role="presentation" cellpadding="0" cellspacing="0"><tr><td align="center" bgcolor="#126b53" style="border-radius:8px;">
                        <a href="{safeLink}" style="display:inline-block;border:14px solid #126b53;border-left-width:24px;border-right-width:24px;border-radius:8px;background-color:#126b53;color:#ffffff;font-size:16px;font-weight:bold;line-height:1.4;text-decoration:none;">{button}</a>
                      </td></tr></table>
                    </td></tr>
                    <tr><td style="padding:0 24px 28px;">
                      <p style="margin:0 0 10px;font-size:14px;line-height:1.6;color:#5d6c65;">If the button does not work, open this link or copy it into your browser:</p>
                      <p style="margin:0;word-break:break-all;overflow-wrap:anywhere;font-size:13px;line-height:1.7;"><a href="{safeLink}" style="color:#126b53;text-decoration:underline;word-break:break-all;overflow-wrap:anywhere;">{safeLink}</a></p>
                    </td></tr>
                    <tr><td style="padding:24px;border-top:1px solid #e6ece9;">
                      <p style="margin:0 0 16px;font-size:13px;line-height:1.6;color:#5d6c65;">{reminder}</p>
                      <p style="margin:0;font-size:14px;line-height:1.6;color:#172c26;">The Negosyo Tracker team</p>
                    </td></tr>
                  </table>
                </td></tr>
              </table>
            </body>
            </html>
            """;
        return new AccountEmail(text, html);
    }
}
