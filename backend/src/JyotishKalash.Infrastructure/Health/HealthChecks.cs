using System.Diagnostics;
using JyotishKalash.Infrastructure.Astrology;
using JyotishKalash.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Diagnostics.HealthChecks;
using Microsoft.Extensions.Options;

namespace JyotishKalash.Infrastructure.Health;

public static class HealthCheckNames
{
    public const string Database = "database";

    public const string VedAstro = "vedastro";

    /// <summary>Named <see cref="HttpClient"/> for the VedAstro reachability probe (no retries, short timeout).</summary>
    public const string VedAstroProbeClient = "vedastro-health";
}

/// <summary>The database answers a trivial query. Unhealthy when it does not: nothing works without it.</summary>
public sealed class DatabaseHealthCheck(AppDbContext db) : IHealthCheck
{
    public async Task<HealthCheckResult> CheckHealthAsync(HealthCheckContext context, CancellationToken cancellationToken = default)
    {
        try
        {
            return await db.Database.CanConnectAsync(cancellationToken)
                ? HealthCheckResult.Healthy()
                : HealthCheckResult.Unhealthy("Cannot connect to the database.");
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            return HealthCheckResult.Unhealthy("Database check failed.", ex);
        }
    }
}

/// <summary>
/// VedAstro answers HTTP at all (any status below 500 counts). This sends no calculation, so it costs nothing on the paid
/// plan, and the result is cached for five minutes. Degraded, never Unhealthy: Kundli and Panchang already cached keep
/// working, so an outage must not take the API out of the load balancer.
/// </summary>
public sealed class VedAstroHealthCheck(IHttpClientFactory httpClients, IOptions<VedAstroOptions> options, IMemoryCache cache) : IHealthCheck
{
    public static readonly TimeSpan CacheFor = TimeSpan.FromMinutes(5);

    private const string CacheKey = "health:vedastro";

    public async Task<HealthCheckResult> CheckHealthAsync(HealthCheckContext context, CancellationToken cancellationToken = default)
    {
        if (cache.TryGetValue(CacheKey, out HealthCheckResult cached))
        {
            return cached;
        }

        var result = await ProbeAsync(cancellationToken);
        cache.Set(CacheKey, result, CacheFor);
        return result;
    }

    private async Task<HealthCheckResult> ProbeAsync(CancellationToken cancellationToken)
    {
        var http = httpClients.CreateClient(HealthCheckNames.VedAstroProbeClient);
        var started = Stopwatch.GetTimestamp();
        try
        {
            using var response = await http.GetAsync(new Uri(options.Value.BaseUrl), HttpCompletionOption.ResponseHeadersRead, cancellationToken);
            var elapsed = Stopwatch.GetElapsedTime(started);
            return (int)response.StatusCode < 500
                ? HealthCheckResult.Healthy($"Reachable in {elapsed.TotalMilliseconds:0} ms.")
                : HealthCheckResult.Degraded($"VedAstro returned HTTP {(int)response.StatusCode}; cached charts still work.");
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException && !cancellationToken.IsCancellationRequested)
        {
            return HealthCheckResult.Degraded("VedAstro is not reachable; cached charts still work.", ex);
        }
    }
}

public static class HealthCheckRegistration
{
    public static IServiceCollection AddApiHealthChecks(this IServiceCollection services)
    {
        services.AddMemoryCache();
        services.AddHttpClient(HealthCheckNames.VedAstroProbeClient, http => http.Timeout = TimeSpan.FromSeconds(5));
        services.AddHealthChecks()
            .AddCheck<DatabaseHealthCheck>(HealthCheckNames.Database, HealthStatus.Unhealthy)
            .AddCheck<VedAstroHealthCheck>(HealthCheckNames.VedAstro, HealthStatus.Degraded);
        return services;
    }
}
