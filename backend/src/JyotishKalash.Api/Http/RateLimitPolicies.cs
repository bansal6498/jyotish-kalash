using System.Threading.RateLimiting;
using Microsoft.AspNetCore.RateLimiting;

namespace JyotishKalash.Api.Http;

/// <summary>Rate limits (<c>RateLimiting</c> section). Auth endpoints are limited per client IP; everything has a global ceiling.</summary>
public sealed class RateLimitOptions
{
    public const string SectionName = "RateLimiting";

    public int AuthPermitLimit { get; set; } = 10;

    public int AuthWindowSeconds { get; set; } = 60;

    /// <summary>Refresh and logout per client IP per minute. Higher than login: many phones share one carrier (CGNAT) IP.</summary>
    public int AuthRefreshPermitLimit { get; set; } = 60;

    /// <summary>
    /// Every other request, per signed-in user (or per client IP for anonymous calls) per minute. A ceiling against
    /// scraping and floods, far above what one person using the app sends.
    /// </summary>
    public int GlobalPermitLimit { get; set; } = 300;

    /// <summary>Astrology calculations (provider calls) per signed-in user (or per IP for guests) per minute.</summary>
    public int AstrologyPermitLimit { get; set; } = 20;

    /// <summary>Payment calls (create order, verify, check) per signed-in user per minute.</summary>
    public int PaymentsPermitLimit { get; set; } = 20;
}

public static class RateLimitPolicies
{
    public const string Auth = "auth";

    public const string AuthRefresh = "auth-refresh";

    public const string Astrology = "astrology";

    public const string Payments = "payments";

    public static IServiceCollection AddApiRateLimiting(this IServiceCollection services, IConfiguration configuration)
    {
        var settings = configuration.GetSection(RateLimitOptions.SectionName).Get<RateLimitOptions>() ?? new RateLimitOptions();

        services.AddRateLimiter(options =>
        {
            options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;

            // Applies to every request on top of the endpoint's own policy. Health probes and Razorpay webhooks are exempt.
            options.GlobalLimiter = PartitionedRateLimiter.Create<HttpContext, string>(context =>
            {
                var path = context.Request.Path;
                if (path.StartsWithSegments($"/{ApiRoutes.V1}/health", StringComparison.OrdinalIgnoreCase)
                    || path.StartsWithSegments($"/{ApiRoutes.V1}/webhooks", StringComparison.OrdinalIgnoreCase))
                {
                    return RateLimitPartition.GetNoLimiter("exempt");
                }

                var key = context.User.FindFirst("sub")?.Value is { } sub
                    ? "u:" + sub
                    : "ip:" + (context.Connection.RemoteIpAddress?.ToString() ?? "unknown");
                return RateLimitPartition.GetFixedWindowLimiter(key, _ => new FixedWindowRateLimiterOptions
                {
                    PermitLimit = settings.GlobalPermitLimit,
                    Window = TimeSpan.FromMinutes(1),
                    QueueLimit = 0,
                });
            });
            options.AddPolicy(AuthRefresh, context => RateLimitPartition.GetFixedWindowLimiter(
                partitionKey: context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
                factory: _ => new FixedWindowRateLimiterOptions
                {
                    PermitLimit = settings.AuthRefreshPermitLimit,
                    Window = TimeSpan.FromMinutes(1),
                    QueueLimit = 0,
                }));
            options.AddPolicy(Auth, context => RateLimitPartition.GetFixedWindowLimiter(
                partitionKey: context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
                factory: _ => new FixedWindowRateLimiterOptions
                {
                    PermitLimit = settings.AuthPermitLimit,
                    Window = TimeSpan.FromSeconds(settings.AuthWindowSeconds),
                    QueueLimit = 0,
                }));
            options.AddPolicy(Astrology, context => RateLimitPartition.GetFixedWindowLimiter(
                partitionKey: context.User.FindFirst("sub")?.Value ?? context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
                factory: _ => new FixedWindowRateLimiterOptions
                {
                    PermitLimit = settings.AstrologyPermitLimit,
                    Window = TimeSpan.FromMinutes(1),
                    QueueLimit = 0,
                }));
            options.AddPolicy(Payments, context => RateLimitPartition.GetFixedWindowLimiter(
                partitionKey: context.User.FindFirst("sub")?.Value ?? context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
                factory: _ => new FixedWindowRateLimiterOptions
                {
                    PermitLimit = settings.PaymentsPermitLimit,
                    Window = TimeSpan.FromMinutes(1),
                    QueueLimit = 0,
                }));
            options.OnRejected = async (context, cancellationToken) =>
            {
                if (context.Lease.TryGetMetadata(MetadataName.RetryAfter, out var retryAfter))
                {
                    context.HttpContext.Response.Headers.RetryAfter = ((int)retryAfter.TotalSeconds).ToString(System.Globalization.CultureInfo.InvariantCulture);
                }

                var problems = context.HttpContext.RequestServices.GetRequiredService<IProblemDetailsService>();
                await problems.WriteAsync(new ProblemDetailsContext
                {
                    HttpContext = context.HttpContext,
                    ProblemDetails = { Status = StatusCodes.Status429TooManyRequests, Title = "Too many requests. Try again shortly." },
                });
            };
        });
        return services;
    }
}
