using JyotishKalash.Api.Http;
using JyotishKalash.Application.Astrology;
using JyotishKalash.Domain.Astrology;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace JyotishKalash.Api.Controllers;

/// <summary>Published daily, monthly and yearly horoscopes. Public, cacheable for 5 minutes (CDN-friendly). Generated
/// horoscopes also carry their sections in <c>contentEn</c>/<c>contentHi</c>.</summary>
[ApiController]
[Route($"{ApiRoutes.V1}/horoscopes")]
[AllowAnonymous]
[Produces("application/json")]
public sealed class HoroscopesController(HoroscopeService horoscopes) : ControllerBase
{
    /// <summary>Short enough that a newly published or corrected horoscope shows within minutes.</summary>
    private const int CacheSeconds = 300;

    /// <summary>Daily horoscopes for a date (default today in IST): all 12 signs, or one with <c>sign</c>.
    /// A sign that is not published yet comes back with <c>available: false</c>; show "coming soon".</summary>
    [HttpGet("daily")]
    [ResponseCache(Duration = CacheSeconds, Location = ResponseCacheLocation.Any)]
    [ProducesResponseType<IReadOnlyList<HoroscopeDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    public async Task<ActionResult<IReadOnlyList<HoroscopeDto>>> Daily([FromQuery] DailyHoroscopeQuery query, CancellationToken cancellationToken) =>
        Ok(await horoscopes.GetPublishedAsync(HoroscopePeriod.Daily, query, cancellationToken));

    /// <summary>Monthly horoscopes for the month containing <c>date</c> (default this month in IST): all 12 signs, or one with <c>sign</c>.
    /// <c>date</c> in the response is the 1st of the month. Unpublished signs come back with <c>available: false</c>.</summary>
    [HttpGet("monthly")]
    [ResponseCache(Duration = CacheSeconds, Location = ResponseCacheLocation.Any)]
    [ProducesResponseType<IReadOnlyList<HoroscopeDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    public async Task<ActionResult<IReadOnlyList<HoroscopeDto>>> Monthly([FromQuery] DailyHoroscopeQuery query, CancellationToken cancellationToken) =>
        Ok(await horoscopes.GetPublishedAsync(HoroscopePeriod.Monthly, query, cancellationToken));

    /// <summary>Yearly horoscopes for the year containing <c>date</c> (default this year in IST): all 12 signs, or one with <c>sign</c>.
    /// <c>date</c> in the response is 1 January. Unpublished signs come back with <c>available: false</c>.</summary>
    [HttpGet("yearly")]
    [ResponseCache(Duration = CacheSeconds, Location = ResponseCacheLocation.Any)]
    [ProducesResponseType<IReadOnlyList<HoroscopeDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    public async Task<ActionResult<IReadOnlyList<HoroscopeDto>>> Yearly([FromQuery] DailyHoroscopeQuery query, CancellationToken cancellationToken) =>
        Ok(await horoscopes.GetPublishedAsync(HoroscopePeriod.Yearly, query, cancellationToken));
}
