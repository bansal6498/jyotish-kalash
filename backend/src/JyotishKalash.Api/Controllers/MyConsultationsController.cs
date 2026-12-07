using JyotishKalash.Api.Auth;
using JyotishKalash.Api.Http;
using JyotishKalash.Application.Common;
using JyotishKalash.Application.Consultations;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace JyotishKalash.Api.Controllers;

/// <summary>My consultation bookings.</summary>
[ApiController]
[Route($"{ApiRoutes.V1}/me/consultations")]
[Authorize(Policy = AuthPolicies.UserOnly)]
[Produces("application/json")]
public sealed class MyConsultationsController(ConsultationService consultations) : ControllerBase
{
    /// <summary>My bookings: <c>upcoming</c> (soonest first), <c>past</c> or <c>cancelled</c> (latest first).</summary>
    [HttpGet]
    [ProducesResponseType<PagedResult<MyBookingDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    public async Task<ActionResult<PagedResult<MyBookingDto>>> List([FromQuery] MyBookingsQuery query, CancellationToken cancellationToken) =>
        Ok(await consultations.ListMineAsync(User.GetSubjectId(), query, cancellationToken));

    /// <summary>One booking. The Meet link appears once the booking is confirmed and the astrologer has added it.</summary>
    /// <response code="404">Not found (or not mine).</response>
    [HttpGet("{id:guid}")]
    [ProducesResponseType<MyBookingDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    public async Task<ActionResult<MyBookingDto>> Get(Guid id, CancellationToken cancellationToken) =>
        Ok(await consultations.GetAsync(User.GetSubjectId(), id, cancellationToken));

    /// <summary>Cancel. An unpaid hold can be cancelled any time; a confirmed booking only up to the cancellation cut-off.</summary>
    /// <response code="404">Not found (or not mine).</response>
    /// <response code="409">`consultation.cancel_window_closed` or `consultation.not_cancellable`.</response>
    [HttpPost("{id:guid}/cancel")]
    [ProducesResponseType<MyBookingDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict, "application/problem+json")]
    public async Task<ActionResult<MyBookingDto>> Cancel(Guid id, CancelBookingRequest request, CancellationToken cancellationToken) =>
        Ok(await consultations.CancelAsync(User.GetSubjectId(), id, request, cancellationToken));

    /// <summary>Move a confirmed booking to another free slot (same type), up to the reschedule cut-off and limit.</summary>
    /// <response code="404">Not found (or not mine).</response>
    /// <response code="409">`consultation.reschedule_window_closed`, `consultation.reschedule_limit`,
    /// `consultation.not_reschedulable`, `consultation.same_slot` or `consultation.slot_unavailable`.</response>
    [HttpPost("{id:guid}/reschedule")]
    [ProducesResponseType<MyBookingDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict, "application/problem+json")]
    public async Task<ActionResult<MyBookingDto>> Reschedule(Guid id, RescheduleBookingRequest request, CancellationToken cancellationToken) =>
        Ok(await consultations.RescheduleAsync(User.GetSubjectId(), id, request, cancellationToken));
}
