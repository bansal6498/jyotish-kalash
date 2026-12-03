using JyotishKalash.Api.Http;
using JyotishKalash.Application.Astrology;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace JyotishKalash.Api.Controllers;

/// <summary>Published horoscopes. Public.</summary>
[ApiController]
[Route($"{ApiRoutes.V1}/horoscopes")]
[AllowAnonymous]
[Produces("application/json")]
public sealed class HoroscopesController(HoroscopeService horoscopes) : ControllerBase
{
    /// <summary>Daily horoscopes for a date (default today in IST): all 12 signs, or one with <c>sign</c>.
    /// A sign that is not published yet comes back with <c>available: false</c>; show "coming soon".</summary>
    [HttpGet("daily")]
    [ProducesResponseType<IReadOnlyList<DailyHoroscopeDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    public async Task<ActionResult<IReadOnlyList<DailyHoroscopeDto>>> Daily([FromQuery] DailyHoroscopeQuery query, CancellationToken cancellationToken) =>
        Ok(await horoscopes.GetDailyAsync(query, cancellationToken));
}
