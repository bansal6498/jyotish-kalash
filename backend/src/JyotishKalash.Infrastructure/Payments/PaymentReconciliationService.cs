using JyotishKalash.Application.Payments;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace JyotishKalash.Infrastructure.Payments;

/// <summary>Background job: runs <see cref="PaymentService.ReconcileAsync"/> every <c>Payments:ReconcileIntervalMinutes</c>.</summary>
public sealed partial class PaymentReconciliationService(
    IServiceScopeFactory scopes, IOptions<PaymentOptions> options, TimeProvider timeProvider, ILogger<PaymentReconciliationService> logger)
    : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        if (!options.Value.JobsEnabled)
        {
            return;
        }

        using var timer = new PeriodicTimer(TimeSpan.FromMinutes(options.Value.ReconcileIntervalMinutes), timeProvider);
        while (await timer.WaitForNextTickAsync(stoppingToken).ConfigureAwait(false))
        {
            try
            {
                await using var scope = scopes.CreateAsyncScope();
                var result = await scope.ServiceProvider.GetRequiredService<PaymentService>().ReconcileAsync(stoppingToken);
                if (result.Settled + result.FulfilmentsRetried + result.RefundsSettled + result.WebhooksProcessed > 0)
                {
                    LogReconciled(result.Checked, result.Settled, result.FulfilmentsRetried, result.RefundsSettled, result.WebhooksProcessed);
                }
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                return;
            }
#pragma warning disable CA1031 // A failed run must not stop the job; the next tick retries.
            catch (Exception ex)
#pragma warning restore CA1031
            {
                LogFailed(ex);
            }
        }
    }

    [LoggerMessage(Level = LogLevel.Information, Message = "Payments reconciled: {Checked} checked, {Settled} settled, {Fulfilments} fulfilments retried, {Refunds} refunds settled, {Webhooks} webhooks processed")]
    private partial void LogReconciled(int @checked, int settled, int fulfilments, int refunds, int webhooks);

    [LoggerMessage(Level = LogLevel.Warning, Message = "Payment reconciliation failed")]
    private partial void LogFailed(Exception exception);
}
