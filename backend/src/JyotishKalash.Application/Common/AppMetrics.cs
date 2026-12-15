using System.Diagnostics.Metrics;

namespace JyotishKalash.Application.Common;

/// <summary>
/// Our own counters, exported to Application Insights as custom metrics (meter <see cref="MeterName"/>). Alerts in
/// <c>infra/</c> watch them. Incoming requests, VedAstro/Razorpay/Firebase calls and SQL are traced automatically.
/// </summary>
public static class AppMetrics
{
    public const string MeterName = "JyotishKalash";

    private static readonly Meter Meter = new(MeterName);

    /// <summary>A verified Razorpay webhook that could not be applied (stored with its error, retried by reconciliation).</summary>
    public static readonly Counter<long> WebhookFailures = Meter.CreateCounter<long>(
        "jk.webhook.failures", description: "Razorpay webhook events that failed to process.");

    /// <summary>An astrology provider call that failed after its retries (the user saw an error or stale data).</summary>
    public static readonly Counter<long> AstrologyFailures = Meter.CreateCounter<long>(
        "jk.astrology.failures", description: "Astrology provider calls that failed after retries.");
}
