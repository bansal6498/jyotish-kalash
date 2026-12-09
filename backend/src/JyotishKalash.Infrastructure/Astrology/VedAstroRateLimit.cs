using System.Threading.RateLimiting;
using JyotishKalash.Application.Astrology;
using Microsoft.Extensions.Options;

namespace JyotishKalash.Infrastructure.Astrology;

/// <summary>
/// One process-wide request budget for VedAstro (<c>VedAstro:RequestsPerMinute</c>). Without a key the free tier allows 5
/// calls a minute, so that is the default then; with a key there is no limit unless one is configured. Calls over the
/// budget wait their turn instead of failing with HTTP 429.
/// </summary>
public sealed class VedAstroRateLimit : IDisposable
{
    private readonly RateLimiter? _limiter;

    public VedAstroRateLimit(IOptions<VedAstroOptions> options)
    {
        ArgumentNullException.ThrowIfNull(options);
        PerMinute = options.Value.RequestsPerMinute ?? (string.IsNullOrEmpty(options.Value.ApiKey) ? VedAstroOptions.FreeTierPerMinute : null);
        if (PerMinute is { } limit)
        {
            _limiter = new SlidingWindowRateLimiter(new SlidingWindowRateLimiterOptions
            {
                PermitLimit = limit,
                Window = TimeSpan.FromMinutes(1),
                SegmentsPerWindow = 12,
                QueueProcessingOrder = QueueProcessingOrder.OldestFirst,
                QueueLimit = int.MaxValue,
                AutoReplenishment = true,
            });
        }
    }

    /// <summary>Calls allowed per minute; null = unlimited.</summary>
    public int? PerMinute { get; }

    /// <summary>Waits until a call may be made.</summary>
    /// <exception cref="AstrologyProviderException">The limiter refused the call (it was disposed).</exception>
    public async ValueTask<IDisposable?> AcquireAsync(CancellationToken cancellationToken)
    {
        if (_limiter is null)
        {
            return null;
        }

        var lease = await _limiter.AcquireAsync(1, cancellationToken);
        if (!lease.IsAcquired)
        {
            lease.Dispose();
            throw new AstrologyProviderException("VedAstro request budget refused the call.");
        }

        return lease;
    }

    public void Dispose() => _limiter?.Dispose();
}

/// <summary>
/// Outermost handler of the VedAstro client: takes a permit before the call enters the retry/timeout pipeline, so time
/// spent waiting for the budget never counts against the per-attempt timeout. Retries inside the pipeline (HTTP 429/5xx,
/// exponential backoff) are not counted again.
/// </summary>
public sealed class VedAstroRateLimitHandler(VedAstroRateLimit limit) : DelegatingHandler
{
    protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
    {
        using var lease = await limit.AcquireAsync(cancellationToken);
        return await base.SendAsync(request, cancellationToken);
    }
}
