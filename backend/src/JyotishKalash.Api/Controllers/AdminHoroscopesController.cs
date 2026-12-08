using JyotishKalash.Api.Auth;
using JyotishKalash.Api.Http;
using JyotishKalash.Application.Astrology;
using JyotishKalash.Domain.Astrology;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace JyotishKalash.Api.Controllers;

/// <summary>Write, copy, publish and schedule daily, monthly and yearly horoscopes. Astrologer admins edit their own; the owner edits the astrologer's.
/// Every endpoint takes <c>period</c> (daily, monthly or yearly; default daily). For monthly and yearly, <c>date</c> may be any day in the
/// month or year; it is stored as the 1st of the month or 1 January.</summary>
[ApiController]
[Route($"{ApiRoutes.V1}/admin/horoscopes")]
[Authorize(Policy = AuthPolicies.AdminAny)]
[Produces("application/json")]
public sealed class AdminHoroscopesController(HoroscopeService horoscopes) : ControllerBase
{
    /// <summary>Calendar: per day (month, year), how many signs are written and published.</summary>
    [HttpGet]
    [ProducesResponseType<IReadOnlyList<AdminHoroscopeDaySummary>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    public async Task<ActionResult<IReadOnlyList<AdminHoroscopeDaySummary>>> Range([FromQuery] AdminHoroscopeRangeQuery query, CancellationToken cancellationToken) =>
        Ok(await horoscopes.GetRangeAsync(User.GetAstrologerId(), query, cancellationToken));

    /// <summary>All 12 signs of a day, month or year (empty text for signs not written yet).</summary>
    [HttpGet("{date}")]
    [ProducesResponseType<AdminHoroscopeDay>(StatusCodes.Status200OK)]
    public async Task<ActionResult<AdminHoroscopeDay>> Day(DateOnly date, [FromQuery] HoroscopePeriod period = HoroscopePeriod.Daily, CancellationToken cancellationToken = default) =>
        Ok(await horoscopes.GetDayAsync(User.GetAstrologerId(), period, date, cancellationToken));

    /// <summary>Save one sign's English and Hindi text. Audited.</summary>
    /// <response code="409">Clearing the text of a published horoscope.</response>
    [HttpPut("{date}/{sign}")]
    [ProducesResponseType<AdminHoroscopeDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict, "application/problem+json")]
    public async Task<ActionResult<AdminHoroscopeDto>> Save(DateOnly date, ZodiacSign sign, SaveHoroscopeRequest request, [FromQuery] HoroscopePeriod period = HoroscopePeriod.Daily, CancellationToken cancellationToken = default) =>
        Ok(await horoscopes.SaveAsync(User.GetSubjectId(), User.GetAstrologerId(), period, date, sign, request, cancellationToken));

    /// <summary>Copy the previous day's (month's, year's) texts into signs that are still empty, as drafts. Audited.</summary>
    /// <response code="409">The previous period has nothing to copy.</response>
    [HttpPost("{date}/copy-previous")]
    [ProducesResponseType<AdminHoroscopeDay>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict, "application/problem+json")]
    public async Task<ActionResult<AdminHoroscopeDay>> CopyPrevious(DateOnly date, [FromQuery] HoroscopePeriod period = HoroscopePeriod.Daily, CancellationToken cancellationToken = default) =>
        Ok(await horoscopes.CopyPreviousDayAsync(User.GetSubjectId(), User.GetAstrologerId(), period, date, cancellationToken));

    /// <summary>Publish all 12 signs now, or schedule them with <c>publishAt</c>. Audited.</summary>
    /// <response code="409">Some sign is missing English or Hindi text.</response>
    [HttpPost("{date}/publish")]
    [ProducesResponseType<AdminHoroscopeDay>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict, "application/problem+json")]
    public async Task<ActionResult<AdminHoroscopeDay>> Publish(DateOnly date, PublishHoroscopeDayRequest request, [FromQuery] HoroscopePeriod period = HoroscopePeriod.Daily, CancellationToken cancellationToken = default) =>
        Ok(await horoscopes.PublishDayAsync(User.GetSubjectId(), User.GetAstrologerId(), period, date, request, cancellationToken));

    /// <summary>Take a day (month, year) back to draft (also cancels a schedule). Audited.</summary>
    [HttpPost("{date}/unpublish")]
    [ProducesResponseType<AdminHoroscopeDay>(StatusCodes.Status200OK)]
    public async Task<ActionResult<AdminHoroscopeDay>> Unpublish(DateOnly date, [FromQuery] HoroscopePeriod period = HoroscopePeriod.Daily, CancellationToken cancellationToken = default) =>
        Ok(await horoscopes.UnpublishDayAsync(User.GetSubjectId(), User.GetAstrologerId(), period, date, cancellationToken));
}
