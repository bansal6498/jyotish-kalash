using JyotishKalash.Api.Auth;
using JyotishKalash.Api.Http;
using JyotishKalash.Application.Astrology;
using JyotishKalash.Domain.Astrology;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace JyotishKalash.Api.Controllers;

/// <summary>Write, copy, publish and schedule daily horoscopes. Astrologer admins edit their own; the owner edits the astrologer's.</summary>
[ApiController]
[Route($"{ApiRoutes.V1}/admin/horoscopes")]
[Authorize(Policy = AuthPolicies.AdminAny)]
[Produces("application/json")]
public sealed class AdminHoroscopesController(HoroscopeService horoscopes) : ControllerBase
{
    /// <summary>Calendar: per day, how many signs are written and published.</summary>
    [HttpGet]
    [ProducesResponseType<IReadOnlyList<AdminHoroscopeDaySummary>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    public async Task<ActionResult<IReadOnlyList<AdminHoroscopeDaySummary>>> Range([FromQuery] AdminHoroscopeRangeQuery query, CancellationToken cancellationToken) =>
        Ok(await horoscopes.GetRangeAsync(User.GetAstrologerId(), query, cancellationToken));

    /// <summary>All 12 signs of a day (empty text for signs not written yet).</summary>
    [HttpGet("{date}")]
    [ProducesResponseType<AdminHoroscopeDay>(StatusCodes.Status200OK)]
    public async Task<ActionResult<AdminHoroscopeDay>> Day(DateOnly date, CancellationToken cancellationToken) =>
        Ok(await horoscopes.GetDayAsync(User.GetAstrologerId(), date, cancellationToken));

    /// <summary>Save one sign's English and Hindi text. Audited.</summary>
    /// <response code="409">Clearing the text of a published horoscope.</response>
    [HttpPut("{date}/{sign}")]
    [ProducesResponseType<AdminHoroscopeDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict, "application/problem+json")]
    public async Task<ActionResult<AdminHoroscopeDto>> Save(DateOnly date, ZodiacSign sign, SaveHoroscopeRequest request, CancellationToken cancellationToken) =>
        Ok(await horoscopes.SaveAsync(User.GetSubjectId(), User.GetAstrologerId(), date, sign, request, cancellationToken));

    /// <summary>Copy the previous day's texts into signs that are still empty, as drafts. Audited.</summary>
    /// <response code="409">The previous day has nothing to copy.</response>
    [HttpPost("{date}/copy-previous")]
    [ProducesResponseType<AdminHoroscopeDay>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict, "application/problem+json")]
    public async Task<ActionResult<AdminHoroscopeDay>> CopyPrevious(DateOnly date, CancellationToken cancellationToken) =>
        Ok(await horoscopes.CopyPreviousDayAsync(User.GetSubjectId(), User.GetAstrologerId(), date, cancellationToken));

    /// <summary>Publish all 12 signs now, or schedule them with <c>publishAt</c>. Audited.</summary>
    /// <response code="409">Some sign is missing English or Hindi text.</response>
    [HttpPost("{date}/publish")]
    [ProducesResponseType<AdminHoroscopeDay>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict, "application/problem+json")]
    public async Task<ActionResult<AdminHoroscopeDay>> Publish(DateOnly date, PublishHoroscopeDayRequest request, CancellationToken cancellationToken) =>
        Ok(await horoscopes.PublishDayAsync(User.GetSubjectId(), User.GetAstrologerId(), date, request, cancellationToken));

    /// <summary>Take a day back to draft (also cancels a schedule). Audited.</summary>
    [HttpPost("{date}/unpublish")]
    [ProducesResponseType<AdminHoroscopeDay>(StatusCodes.Status200OK)]
    public async Task<ActionResult<AdminHoroscopeDay>> Unpublish(DateOnly date, CancellationToken cancellationToken) =>
        Ok(await horoscopes.UnpublishDayAsync(User.GetSubjectId(), User.GetAstrologerId(), date, cancellationToken));
}
