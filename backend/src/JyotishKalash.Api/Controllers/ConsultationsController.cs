using JyotishKalash.Api.Auth;
using JyotishKalash.Api.Http;
using JyotishKalash.Application.Consultations;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace JyotishKalash.Api.Controllers;

/// <summary>Consultation catalog, free slots and booking.</summary>
[ApiController]
[Route($"{ApiRoutes.V1}/consultations")]
[Produces("application/json")]
public sealed class ConsultationsController(ConsultationService consultations) : ControllerBase
{
    /// <summary>The astrologer, active consultation types (duration, audio/video, price) and booking rules. Public.</summary>
    [HttpGet("types")]
    [AllowAnonymous]
    [ProducesResponseType<ConsultationCatalogDto>(StatusCodes.Status200OK)]
    public async Task<ActionResult<ConsultationCatalogDto>> Types(CancellationToken cancellationToken) =>
        Ok(await consultations.GetCatalogAsync(cancellationToken));

    /// <summary>Free slots per IST day for a type, from the weekly hours minus blocked time and existing bookings
    /// (with the gap between sessions), respecting minimum notice and the booking horizon. Public.</summary>
    /// <response code="404">Unknown or inactive type.</response>
    [HttpGet("slots")]
    [AllowAnonymous]
    [ProducesResponseType<IReadOnlyList<SlotDayDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    public async Task<ActionResult<IReadOnlyList<SlotDayDto>>> Slots([FromQuery] SlotsQuery query, CancellationToken cancellationToken) =>
        Ok(await consultations.GetSlotsAsync(query, cancellationToken));

    /// <summary>Book a slot. Creates a <c>pendingPayment</c> booking that holds the slot for the hold time (payment comes
    /// in 1.7); my earlier unpaid hold, if any, is released. The price is taken from the type.</summary>
    /// <response code="201">Booked.</response>
    /// <response code="404">Unknown type or birth profile.</response>
    /// <response code="409">`consultation.slot_unavailable`: someone else took it, or it is no longer offered.</response>
    [HttpPost("bookings")]
    [Authorize(Policy = AuthPolicies.UserOnly)]
    [ProducesResponseType<MyBookingDto>(StatusCodes.Status201Created)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict, "application/problem+json")]
    public async Task<ActionResult<MyBookingDto>> Book(CreateBookingRequest request, CancellationToken cancellationToken)
    {
        var booking = await consultations.CreateAsync(User.GetSubjectId(), request, cancellationToken);
        return CreatedAtAction(nameof(MyConsultationsController.Get), "MyConsultations", new { id = booking.Id }, booking);
    }
}
