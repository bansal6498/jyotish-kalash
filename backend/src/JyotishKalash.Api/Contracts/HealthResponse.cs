namespace JyotishKalash.Api.Contracts;

/// <summary>API liveness information.</summary>
/// <param name="Status">Always <c>ok</c> when the API is serving requests.</param>
/// <param name="Version">API version, e.g. <c>0.1.0</c>.</param>
/// <param name="Time">Current server time in UTC.</param>
public sealed record HealthResponse(string Status, string Version, DateTimeOffset Time);

/// <summary>One dependency in the readiness report.</summary>
/// <param name="Status"><c>healthy</c>, <c>degraded</c> or <c>unhealthy</c>.</param>
/// <param name="DurationMs">How long the check took (0 when served from the 5-minute cache).</param>
/// <param name="Description">What was found, without secrets.</param>
public sealed record DependencyHealth(string Status, double DurationMs, string? Description);

/// <summary>Readiness: whether the API can serve requests, dependency by dependency.</summary>
/// <param name="Status"><c>healthy</c>; <c>degraded</c> when VedAstro is unreachable (cached data still served); <c>unhealthy</c> when the database is down (HTTP 503).</param>
/// <param name="Version">API version.</param>
/// <param name="Checks">Per dependency: <c>database</c>, <c>vedastro</c>.</param>
public sealed record ReadinessResponse(string Status, string Version, IReadOnlyDictionary<string, DependencyHealth> Checks);
