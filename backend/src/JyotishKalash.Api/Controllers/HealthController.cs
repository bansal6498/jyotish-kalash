using System.Reflection;
using JyotishKalash.Api.Contracts;
using JyotishKalash.Api.Http;
using Microsoft.AspNetCore.Mvc;

namespace JyotishKalash.Api.Controllers;

[ApiController]
[Route($"{ApiRoutes.V1}/health")]
[Microsoft.AspNetCore.Authorization.AllowAnonymous]
[Produces("application/json")]
public sealed class HealthController(TimeProvider timeProvider) : ControllerBase
{
    private static readonly string Version = ResolveVersion();

    /// <summary>Returns API status, version and current server time (UTC).</summary>
    /// <response code="200">The API is up. Example: <c>{ "status": "ok", "version": "0.1.0", "time": "2026-11-30T10:15:00+00:00" }</c></response>
    [HttpGet]
    [ProducesResponseType<HealthResponse>(StatusCodes.Status200OK)]
    public ActionResult<HealthResponse> Get() =>
        Ok(new HealthResponse("ok", Version, timeProvider.GetUtcNow()));

    private static string ResolveVersion()
    {
        var informational = typeof(HealthController).Assembly
            .GetCustomAttribute<AssemblyInformationalVersionAttribute>()?.InformationalVersion;

        // Strip the "+<commit sha>" suffix the SDK appends.
        return informational?.Split('+')[0] ?? "0.0.0";
    }
}
