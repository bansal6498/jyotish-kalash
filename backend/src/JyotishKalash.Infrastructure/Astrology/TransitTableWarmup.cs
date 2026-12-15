using JyotishKalash.Application.Astrology;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace JyotishKalash.Infrastructure.Astrology;

/// <summary>
/// Background job at startup: builds missing or outdated transit tables (Saturn), retrying hourly if the provider fails.
/// The endpoint serves the stored table, so requests never wait for a build.
/// </summary>
public sealed partial class TransitTableWarmup(
    IServiceScopeFactory scopes,
    IOptions<AstrologyOptions> options,
    TimeProvider timeProvider,
    ILogger<TransitTableWarmup> logger)
    : BackgroundService
{
    private static readonly TimeSpan RetryDelay = TimeSpan.FromHours(1);

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        if (!options.Value.BuildTransitTablesOnStartup)
        {
            return;
        }

        foreach (var planet in TransitService.Planets)
        {
            while (true)
            {
                try
                {
                    await using var scope = scopes.CreateAsyncScope();
                    await scope.ServiceProvider.GetRequiredService<TransitService>().EnsureAsync(planet, stoppingToken);
                    break;
                }
                catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
                {
                    return;
                }
#pragma warning disable CA1031 // A failed build must not stop the host; it is retried later.
                catch (Exception ex)
#pragma warning restore CA1031
                {
                    LogFailed(ex, planet.ToString());
                }

                try
                {
                    await Task.Delay(RetryDelay, timeProvider, stoppingToken);
                }
                catch (OperationCanceledException)
                {
                    return;
                }
            }
        }
    }

    [LoggerMessage(Level = LogLevel.Warning, Message = "Building the {Planet} transit table failed; retrying in an hour")]
    private partial void LogFailed(Exception exception, string planet);
}
