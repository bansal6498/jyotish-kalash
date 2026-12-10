using JyotishKalash.Application.Notifications;
using MailKit;
using MailKit.Net.Smtp;
using MailKit.Security;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using MimeKit;

namespace JyotishKalash.Infrastructure.Notifications;

/// <summary>SMTP settings (<c>Smtp</c> section). Staff alert emails only; nothing is sent while <see cref="Host"/> is empty.</summary>
public sealed class SmtpOptions
{
    public const string SectionName = "Smtp";

    public string Host { get; set; } = string.Empty;

    /// <summary>587 with <see cref="Security"/> <c>StartTls</c> (usual), or 465 with <c>SslOnConnect</c>.</summary>
    public int Port { get; set; } = 587;

    /// <summary><c>StartTls</c>, <c>SslOnConnect</c> or <c>None</c> (only for a local test server).</summary>
    public string Security { get; set; } = "StartTls";

    public string Username { get; set; } = string.Empty;

    /// <summary>User-secrets / Key Vault only. For Gmail this is an app password, not the account password.</summary>
    public string Password { get; set; } = string.Empty;

    public string FromAddress { get; set; } = string.Empty;

    public string FromName { get; set; } = "Jyotish Kalash";

    public int TimeoutSeconds { get; set; } = 15;
}

/// <summary>Sends plain-text emails through any SMTP server with MailKit.</summary>
public sealed partial class SmtpEmailSender(IOptions<SmtpOptions> options, ILogger<SmtpEmailSender> logger) : IEmailSender
{
    public bool IsConfigured => options.Value.Host.Length > 0 && options.Value.FromAddress.Length > 0;

    public async Task SendAsync(EmailMessage message, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(message);
        if (!IsConfigured || message.To.Count == 0)
        {
            return;
        }

        var o = options.Value;
        var mime = new MimeMessage();
        mime.From.Add(new MailboxAddress(o.FromName, o.FromAddress));
        foreach (var to in message.To)
        {
            mime.To.Add(MailboxAddress.Parse(to));
        }

        mime.Subject = message.Subject;
        mime.Body = new TextPart("plain") { Text = message.TextBody };

        using var client = new SmtpClient { Timeout = o.TimeoutSeconds * 1000 };
        var security = o.Security switch
        {
            "SslOnConnect" => SecureSocketOptions.SslOnConnect,
            "None" => SecureSocketOptions.None,
            _ => SecureSocketOptions.StartTls,
        };
        await client.ConnectAsync(o.Host, o.Port, security, cancellationToken);
        if (o.Username.Length > 0)
        {
            await client.AuthenticateAsync(o.Username, o.Password, cancellationToken);
        }

        await client.SendAsync(new SendRequest(mime), cancellationToken);
        await client.DisconnectAsync(true, cancellationToken);
        LogSent(message.To.Count);
    }

    [LoggerMessage(Level = LogLevel.Information, Message = "Sent an alert email to {Count} recipient(s)")]
    private partial void LogSent(int count);
}
