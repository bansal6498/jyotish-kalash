using JyotishKalash.Api.Http;
using JyotishKalash.Application.Astrology;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace JyotishKalash.Api.Controllers;

/// <summary>Daily Panchang for a place. Cached per place (≈1 km) and local date. Open to guests (no login).</summary>
[ApiController]
[AllowAnonymous]
[Route($"{ApiRoutes.V1}/panchang")]
[Produces("application/json")]
public sealed class PanchangController(PanchangService panchang) : ControllerBase
{
    /// <summary>Panchang at local sunrise: tithi and nakshatra with end times, yoga, karana, vara, paksha, Rahu Kaal, Yamaganda, Gulika, Abhijit.</summary>
    /// <response code="400">Validation failed.</response>
    /// <response code="503">Provider down and this place/date is not cached.</response>
    [HttpGet]
    [EnableRateLimiting(RateLimitPolicies.Astrology)]
    [ProducesResponseType<PanchangResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status503ServiceUnavailable, "application/problem+json")]
    public async Task<ActionResult<PanchangResponse>> Get([FromQuery] PanchangQuery query, CancellationToken cancellationToken) =>
        Ok(await panchang.GetAsync(query, cancellationToken));
}
