using JyotishKalash.Api.Http;
using JyotishKalash.Application.Astrology;
using JyotishKalash.Domain.Astrology;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace JyotishKalash.Api.Controllers;

/// <summary>Planet transit tables, the same for every user. Open to guests (no login).</summary>
[ApiController]
[AllowAnonymous]
[Route($"{ApiRoutes.V1}/transits")]
[Produces("application/json")]
public sealed class TransitsController(TransitService transits) : ControllerBase
{
    /// <summary>
    /// Saturn's sidereal sign changes (to the minute, retrograde re-entries included) and stations, 1900–2200 UTC.
    /// The app works out Sade Sati and Dhaiya from this and the Moon sign.
    /// </summary>
    /// <response code="503">The table is still being built, or the provider is down.</response>
    [HttpGet("saturn")]
    [EnableRateLimiting(RateLimitPolicies.Astrology)]
    [ResponseCache(Duration = 86400, Location = ResponseCacheLocation.Any)]
    [ProducesResponseType<TransitTableResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status503ServiceUnavailable, "application/problem+json")]
    public async Task<ActionResult<TransitTableResponse>> Saturn(CancellationToken cancellationToken) =>
        Ok(await transits.GetAsync(Planet.Saturn, cancellationToken));
}
