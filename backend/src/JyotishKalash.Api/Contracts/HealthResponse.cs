namespace JyotishKalash.Api.Contracts;

/// <summary>API liveness information.</summary>
/// <param name="Status">Always <c>ok</c> when the API is serving requests.</param>
/// <param name="Version">API version, e.g. <c>0.1.0</c>.</param>
/// <param name="Time">Current server time in UTC.</param>
public sealed record HealthResponse(string Status, string Version, DateTimeOffset Time);
