using System.Reflection;
using JyotishKalash.Api.Contracts;
using JyotishKalash.Api.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Diagnostics.HealthChecks;

namespace JyotishKalash.Api.Controllers;

[ApiController]
[Route($"{ApiRoutes.V1}/health")]
[Microsoft.AspNetCore.Authorization.AllowAnonymous]
[Produces("application/json")]
public sealed class HealthController(TimeProvider timeProvider, HealthCheckService healthChecks) : ControllerBase
{
    private static readonly string Version = ResolveVersion();

    /// <summary>Returns API status, version and current server time (UTC).</summary>
    /// <response code="200">The API is up. Example: <c>{ "status": "ok", "version": "0.1.0", "time": "2026-11-30T10:15:00+00:00" }</c></response>
    [HttpGet]
    [ProducesResponseType<HealthResponse>(StatusCodes.Status200OK)]
    public ActionResult<HealthResponse> Get() =>
        Ok(new HealthResponse("ok", Version, timeProvider.GetUtcNow()));

    /// <summary>
    /// Readiness: checks the database and whether VedAstro is reachable (cached 5 minutes, no paid call). App Service's
    /// health probe uses the plain <c>/health</c> instead, so a VedAstro outage never takes the API out of rotation.
    /// </summary>
    /// <response code="200">Healthy or degraded (VedAstro unreachable; cached charts still served).</response>
    /// <response code="503">Unhealthy: the database is not reachable.</response>
    [HttpGet("ready")]
    [ProducesResponseType<ReadinessResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ReadinessResponse>(StatusCodes.Status503ServiceUnavailable)]
    public async Task<ActionResult<ReadinessResponse>> Ready(CancellationToken cancellationToken)
    {
        var report = await healthChecks.CheckHealthAsync(cancellationToken);
        var body = new ReadinessResponse(
            Name(report.Status),
            Version,
            report.Entries.ToDictionary(e => e.Key, e => new DependencyHealth(Name(e.Value.Status), Math.Round(e.Value.Duration.TotalMilliseconds, 1), e.Value.Description)));
        return report.Status == HealthStatus.Unhealthy ? StatusCode(StatusCodes.Status503ServiceUnavailable, body) : Ok(body);
    }

    private static string Name(HealthStatus status) => status switch
    {
        HealthStatus.Healthy => "healthy",
        HealthStatus.Degraded => "degraded",
        _ => "unhealthy",
    };

    private static string ResolveVersion()
    {
        var informational = typeof(HealthController).Assembly
            .GetCustomAttribute<AssemblyInformationalVersionAttribute>()?.InformationalVersion;

        // Strip the "+<commit sha>" suffix the SDK appends.
        return informational?.Split('+')[0] ?? "0.0.0";
    }
}
