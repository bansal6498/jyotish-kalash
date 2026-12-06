using JyotishKalash.Api.Auth;
using JyotishKalash.Api.Http;
using JyotishKalash.Application.Common;
using JyotishKalash.Application.Consultations;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace JyotishKalash.Api.Controllers;

/// <summary>
/// Consultation setup and bookings. Astrologer admins manage their own calendar; the owner manages the astrologer's.
/// Every change is audited.
/// </summary>
[ApiController]
[Route($"{ApiRoutes.V1}/admin/consultations")]
[Authorize(Policy = AuthPolicies.AdminAny)]
[Produces("application/json")]
public sealed class AdminConsultationsController(AdminConsultationService admin) : ControllerBase
{
    // ---------- Types ----------

    /// <summary>All consultation types (active and inactive).</summary>
    [HttpGet("types")]
    [ProducesResponseType<IReadOnlyList<AdminConsultationTypeDto>>(StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<AdminConsultationTypeDto>>> Types(CancellationToken cancellationToken) =>
        Ok(await admin.ListTypesAsync(User.GetAstrologerId(), cancellationToken));

    /// <summary>Add a type (duration, audio/video, price).</summary>
    /// <response code="201">Created.</response>
    [HttpPost("types")]
    [ProducesResponseType<AdminConsultationTypeDto>(StatusCodes.Status201Created)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    public async Task<ActionResult<AdminConsultationTypeDto>> CreateType(SaveConsultationTypeRequest request, CancellationToken cancellationToken)
    {
        var created = await admin.CreateTypeAsync(User.GetSubjectId(), User.GetAstrologerId(), request, cancellationToken);
        return CreatedAtAction(nameof(Types), null, created);
    }

    /// <summary>Change a type. Bookings already made keep their price.</summary>
    /// <response code="404">Not found.</response>
    [HttpPut("types/{id:guid}")]
    [ProducesResponseType<AdminConsultationTypeDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    public async Task<ActionResult<AdminConsultationTypeDto>> UpdateType(Guid id, SaveConsultationTypeRequest request, CancellationToken cancellationToken) =>
        Ok(await admin.UpdateTypeAsync(User.GetSubjectId(), User.GetAstrologerId(), id, request, cancellationToken));

    /// <summary>Remove a type. Existing bookings keep it.</summary>
    /// <response code="204">Removed.</response>
    /// <response code="404">Not found.</response>
    [HttpDelete("types/{id:guid}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    public async Task<IActionResult> DeleteType(Guid id, CancellationToken cancellationToken)
    {
        await admin.DeleteTypeAsync(User.GetSubjectId(), User.GetAstrologerId(), id, cancellationToken);
        return NoContent();
    }

    // ---------- Availability ----------

    /// <summary>The weekly working hours (IST), Monday first.</summary>
    [HttpGet("availability")]
    [ProducesResponseType<IReadOnlyList<AvailabilityWindowDto>>(StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<AvailabilityWindowDto>>> Availability(CancellationToken cancellationToken) =>
        Ok(await admin.GetAvailabilityAsync(User.GetAstrologerId(), cancellationToken));

    /// <summary>Replace the weekly working hours. Slots in the app change at once; existing bookings stay.</summary>
    [HttpPut("availability")]
    [ProducesResponseType<IReadOnlyList<AvailabilityWindowDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    public async Task<ActionResult<IReadOnlyList<AvailabilityWindowDto>>> SaveAvailability(SaveAvailabilityRequest request, CancellationToken cancellationToken) =>
        Ok(await admin.SaveAvailabilityAsync(User.GetSubjectId(), User.GetAstrologerId(), request, cancellationToken));

    // ---------- Blocked periods ----------

    /// <summary>Blocked periods overlapping the range (default: from today on).</summary>
    [HttpGet("blocked")]
    [ProducesResponseType<IReadOnlyList<BlockedPeriodDto>>(StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<BlockedPeriodDto>>> Blocked([FromQuery] BlockedPeriodsQuery query, CancellationToken cancellationToken) =>
        Ok(await admin.ListBlockedAsync(User.GetAstrologerId(), query, cancellationToken));

    /// <summary>Block time (leave, travel). Bookings already inside it are listed in the response, not cancelled.</summary>
    /// <response code="201">Created.</response>
    [HttpPost("blocked")]
    [ProducesResponseType<BlockedPeriodCreatedDto>(StatusCodes.Status201Created)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    public async Task<ActionResult<BlockedPeriodCreatedDto>> Block(CreateBlockedPeriodRequest request, CancellationToken cancellationToken)
    {
        var created = await admin.CreateBlockedAsync(User.GetSubjectId(), User.GetAstrologerId(), request, cancellationToken);
        return CreatedAtAction(nameof(Blocked), null, created);
    }

    /// <summary>Remove a blocked period.</summary>
    /// <response code="204">Removed.</response>
    /// <response code="404">Not found.</response>
    [HttpDelete("blocked/{id:guid}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    public async Task<IActionResult> Unblock(Guid id, CancellationToken cancellationToken)
    {
        await admin.DeleteBlockedAsync(User.GetSubjectId(), User.GetAstrologerId(), id, cancellationToken);
        return NoContent();
    }

    // ---------- Settings ----------

    /// <summary>Booking rules: gap, notice, horizon, hold, cancel/reschedule cut-offs.</summary>
    [HttpGet("settings")]
    [ProducesResponseType<BookingSettingsDto>(StatusCodes.Status200OK)]
    public async Task<ActionResult<BookingSettingsDto>> Settings(CancellationToken cancellationToken) =>
        Ok(await admin.GetSettingsAsync(User.GetAstrologerId(), cancellationToken));

    /// <summary>Save the booking rules.</summary>
    [HttpPut("settings")]
    [ProducesResponseType<BookingSettingsDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    public async Task<ActionResult<BookingSettingsDto>> SaveSettings(BookingSettingsDto request, CancellationToken cancellationToken) =>
        Ok(await admin.SaveSettingsAsync(User.GetSubjectId(), User.GetAstrologerId(), request, cancellationToken));

    // ---------- Bookings ----------

    /// <summary>Bookings table: filter by IST date range, status and search (booking number, name, phone digits). Latest first.</summary>
    [HttpGet("bookings")]
    [ProducesResponseType<PagedResult<AdminBookingListItem>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    public async Task<ActionResult<PagedResult<AdminBookingListItem>>> Bookings([FromQuery] AdminBookingsQuery query, CancellationToken cancellationToken) =>
        Ok(await admin.ListBookingsAsync(User.GetAstrologerId(), query, cancellationToken));

    /// <summary>Calendar (day/week): bookings that hold time in the IST date range.</summary>
    [HttpGet("calendar")]
    [ProducesResponseType<IReadOnlyList<AdminBookingListItem>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    public async Task<ActionResult<IReadOnlyList<AdminBookingListItem>>> Calendar([FromQuery] AdminCalendarQuery query, CancellationToken cancellationToken) =>
        Ok(await admin.CalendarAsync(User.GetAstrologerId(), query, cancellationToken));

    /// <summary>Booking detail: user, question, birth details with a Kundli summary, Meet link, notes.</summary>
    /// <response code="404">Not found.</response>
    [HttpGet("bookings/{id:guid}")]
    [ProducesResponseType<AdminBookingDetail>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    public async Task<ActionResult<AdminBookingDetail>> Booking(Guid id, CancellationToken cancellationToken) =>
        Ok(await admin.GetBookingAsync(User.GetAstrologerId(), id, cancellationToken));

    /// <summary>Set or clear the Google Meet link.</summary>
    /// <response code="409">The booking is closed.</response>
    [HttpPut("bookings/{id:guid}/meet-link")]
    [ProducesResponseType<AdminBookingDetail>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict, "application/problem+json")]
    public async Task<ActionResult<AdminBookingDetail>> SetMeetLink(Guid id, SetMeetLinkRequest request, CancellationToken cancellationToken) =>
        Ok(await admin.SetMeetLinkAsync(User.GetSubjectId(), User.GetAstrologerId(), id, request, cancellationToken));

    /// <summary>Internal notes.</summary>
    [HttpPut("bookings/{id:guid}/notes")]
    [ProducesResponseType<AdminBookingDetail>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    public async Task<ActionResult<AdminBookingDetail>> SetNotes(Guid id, SetAdminNotesRequest request, CancellationToken cancellationToken) =>
        Ok(await admin.SetNotesAsync(User.GetSubjectId(), User.GetAstrologerId(), id, request, cancellationToken));

    /// <summary>Mark a confirmed booking completed (after its start).</summary>
    /// <response code="409">Not confirmed, or not started yet.</response>
    [HttpPost("bookings/{id:guid}/complete")]
    [ProducesResponseType<AdminBookingDetail>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict, "application/problem+json")]
    public async Task<ActionResult<AdminBookingDetail>> Complete(Guid id, CancellationToken cancellationToken) =>
        Ok(await admin.CompleteAsync(User.GetSubjectId(), User.GetAstrologerId(), id, cancellationToken));

    /// <summary>Mark a confirmed booking as no-show (after its start).</summary>
    /// <response code="409">Not confirmed, or not started yet.</response>
    [HttpPost("bookings/{id:guid}/no-show")]
    [ProducesResponseType<AdminBookingDetail>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict, "application/problem+json")]
    public async Task<ActionResult<AdminBookingDetail>> NoShow(Guid id, CancellationToken cancellationToken) =>
        Ok(await admin.NoShowAsync(User.GetSubjectId(), User.GetAstrologerId(), id, cancellationToken));

    /// <summary>Cancel a pending or confirmed booking with a reason (shown to the user).</summary>
    /// <response code="409">Already closed.</response>
    [HttpPost("bookings/{id:guid}/cancel")]
    [ProducesResponseType<AdminBookingDetail>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict, "application/problem+json")]
    public async Task<ActionResult<AdminBookingDetail>> Cancel(Guid id, AdminCancelBookingRequest request, CancellationToken cancellationToken) =>
        Ok(await admin.CancelAsync(User.GetSubjectId(), User.GetAstrologerId(), id, request, cancellationToken));
}
