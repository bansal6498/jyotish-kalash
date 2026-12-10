using JyotishKalash.Application.Notifications;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace JyotishKalash.Infrastructure.Notifications;

/// <summary>
/// Background job: every <see cref="NotificationOptions.ReminderSweepSeconds"/> sends the consultation reminders that are
/// due. All state lives in the database (a reminder is stored under a unique key before it is pushed), so a restart
/// neither loses nor repeats reminders, and several API instances can run it side by side.
/// </summary>
public sealed partial class ReminderJob(IServiceScopeFactory scopes, IOptions<NotificationOptions> options, TimeProvider timeProvider, ILogger<ReminderJob> logger)
    : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        if (!options.Value.RemindersEnabled)
        {
            return;
        }

        using var timer = new PeriodicTimer(TimeSpan.FromSeconds(options.Value.ReminderSweepSeconds), timeProvider);
        do
        {
            try
            {
                await using var scope = scopes.CreateAsyncScope();
                var sent = await scope.ServiceProvider.GetRequiredService<ReminderService>().SendDueAsync(stoppingToken);
                if (sent > 0)
                {
                    LogSent(sent);
                }
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                return;
            }
#pragma warning disable CA1031 // A failed sweep must not stop the job; the next tick retries.
            catch (Exception ex)
#pragma warning restore CA1031
            {
                LogFailed(ex);
            }
        }
        while (await timer.WaitForNextTickAsync(stoppingToken).ConfigureAwait(false));
    }

    [LoggerMessage(Level = LogLevel.Information, Message = "Sent {Count} consultation reminder(s)")]
    private partial void LogSent(int count);

    [LoggerMessage(Level = LogLevel.Warning, Message = "Consultation reminder sweep failed")]
    private partial void LogFailed(Exception exception);
}
