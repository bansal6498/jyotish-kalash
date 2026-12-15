using JyotishKalash.Api.Auth;
using JyotishKalash.Api.Http;
using JyotishKalash.Application.Common;
using JyotishKalash.Application.Payments;
using JyotishKalash.Application.Poojas;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace JyotishKalash.Api.Controllers;

/// <summary>Pooja catalogue. Public.</summary>
[ApiController]
[Route($"{ApiRoutes.V1}/poojas")]
[AllowAnonymous]
[Produces("application/json")]
public sealed class PoojasController(PoojaService poojas) : ControllerBase
{
    /// <summary>Active poojas in display order, with the lowest price over their places.</summary>
    [HttpGet]
    [ProducesResponseType<IReadOnlyList<PoojaListItemDto>>(StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<PoojaListItemDto>>> List(CancellationToken cancellationToken) =>
        Ok(await poojas.ListAsync(cancellationToken));

    /// <summary>One pooja with its places and prices, the advance (if offered) and the cancellation fee.</summary>
    /// <response code="404">Not found or not offered.</response>
    [HttpGet("{id:guid}")]
    [ProducesResponseType<PoojaDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    public async Task<ActionResult<PoojaDto>> Get(Guid id, CancellationToken cancellationToken) =>
        Ok(await poojas.GetAsync(id, cancellationToken));
}

/// <summary>
/// Booking a pooja. The astrologer fixes the date from the muhurat afterwards. Pay with <c>POST /payments</c>
/// (purposeType <c>Pooja</c>, purposeId = booking id); the balance later with <c>POST /me/pooja-bookings/{id}/pay-balance</c>.
/// </summary>
[ApiController]
[Route($"{ApiRoutes.V1}/pooja-bookings")]
[Authorize(Policy = AuthPolicies.UserOnly)]
[Produces("application/json")]
public sealed class PoojaBookingsController(PoojaService poojas) : ControllerBase
{
    /// <summary>
    /// Book a pooja at one of its places, with the participants' details. The price is worked out here. The first payment
    /// is the full price, or the advance when asked for and the pooja allows it. Unpaid bookings lapse after 24 hours.
    /// </summary>
    /// <response code="201">Booked; pay for it next.</response>
    /// <response code="400">`pooja.place_unknown`, `pooja.too_many_participants`, `pooja.advance_unavailable` or `pooja.preferred_date_invalid`.</response>
    /// <response code="404">Pooja not found.</response>
    [HttpPost]
    [EnableRateLimiting(RateLimitPolicies.Payments)]
    [ProducesResponseType<PoojaBookingDto>(StatusCodes.Status201Created)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    public async Task<ActionResult<PoojaBookingDto>> Create(CreatePoojaBookingRequest request, CancellationToken cancellationToken)
    {
        var booking = await poojas.CreateAsync(User.GetSubjectId(), request, cancellationToken);
        return CreatedAtAction(nameof(MyPoojaBookingsController.Get), "MyPoojaBookings", new { id = booking.Id }, booking);
    }
}

/// <summary>My pooja bookings.</summary>
[ApiController]
[Route($"{ApiRoutes.V1}/me/pooja-bookings")]
[Authorize(Policy = AuthPolicies.UserOnly)]
[Produces("application/json")]
public sealed class MyPoojaBookingsController(PoojaService poojas) : ControllerBase
{
    /// <summary>My pooja bookings, newest first (unpaid bookings that lapsed are left out).</summary>
    [HttpGet]
    [ProducesResponseType<PagedResult<PoojaBookingListItemDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    public async Task<ActionResult<PagedResult<PoojaBookingListItemDto>>> List([FromQuery] PageRequest page, CancellationToken cancellationToken) =>
        Ok(await poojas.ListMineAsync(User.GetSubjectId(), page, cancellationToken));

    /// <summary>One booking with participants, the date (once fixed), payments and what can be done next.</summary>
    /// <response code="404">Not found (or not mine).</response>
    [HttpGet("{id:guid}")]
    [ProducesResponseType<PoojaBookingDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    public async Task<ActionResult<PoojaBookingDto>> Get(Guid id, CancellationToken cancellationToken) =>
        Ok(await poojas.GetMineAsync(User.GetSubjectId(), id, cancellationToken));

    /// <summary>
    /// Checkout for what is due now: the balance after an advance (or, for an unpaid booking, its first payment; same as
    /// <c>POST /payments</c>).
    /// </summary>
    /// <response code="404">Not found (or not mine).</response>
    /// <response code="409">`payment.not_payable` (nothing due, or lapsed) or `payment.in_progress`.</response>
    /// <response code="503">`payment.not_configured`.</response>
    [HttpPost("{id:guid}/pay-balance")]
    [ProducesResponseType<CheckoutDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status503ServiceUnavailable, "application/problem+json")]
    public async Task<ActionResult<CheckoutDto>> PayBalance(Guid id, CancellationToken cancellationToken) =>
        Ok(await poojas.PayAsync(User.GetSubjectId(), id, cancellationToken));

    /// <summary>
    /// Cancel until the end of the day before the pooja (IST), or any time while no date is fixed. The pooja's cancellation
    /// fee is kept from what was paid; the rest is refunded automatically.
    /// </summary>
    /// <response code="404">Not found (or not mine).</response>
    /// <response code="409">`pooja.cancel_window_closed` (contact support) or `pooja.not_cancellable`.</response>
    [HttpPost("{id:guid}/cancel")]
    [ProducesResponseType<PoojaBookingDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict, "application/problem+json")]
    public async Task<ActionResult<PoojaBookingDto>> Cancel(Guid id, CancelPoojaBookingRequest request, CancellationToken cancellationToken) =>
        Ok(await poojas.CancelAsync(User.GetSubjectId(), id, request, cancellationToken));

    /// <summary>Book the same pooja again with the same participants and sankalp (today's price). Pay for the new booking next.</summary>
    /// <response code="201">The new booking.</response>
    /// <response code="404">Not found (or not mine).</response>
    /// <response code="409">`pooja.unavailable` or `pooja.rebook_unavailable`.</response>
    [HttpPost("{id:guid}/rebook")]
    [ProducesResponseType<PoojaBookingDto>(StatusCodes.Status201Created)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict, "application/problem+json")]
    public async Task<ActionResult<PoojaBookingDto>> Rebook(Guid id, RebookPoojaRequest request, CancellationToken cancellationToken)
    {
        var booking = await poojas.RebookAsync(User.GetSubjectId(), id, request, cancellationToken);
        return CreatedAtAction(nameof(Get), new { id = booking.Id }, booking);
    }

    /// <summary>The pooja certificate as a printable HTML page (English and Hindi). Only for the booking's owner, once completed.</summary>
    /// <response code="404">Not found (or not mine).</response>
    /// <response code="409">`pooja.certificate_unavailable` until the pooja is completed.</response>
    [HttpGet("{id:guid}/certificate")]
    [Produces("text/html")]
    [ProducesResponseType<string>(StatusCodes.Status200OK, "text/html")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict, "application/problem+json")]
    public async Task<IActionResult> Certificate(Guid id, CancellationToken cancellationToken) =>
        Content(await poojas.GetCertificateHtmlAsync(User.GetSubjectId(), id, cancellationToken), "text/html; charset=utf-8");
}

/// <summary>Pooja admin: catalogue, bookings by date, muhurat date, completion, cancel + refund. Every change is audited.</summary>
[ApiController]
[Route($"{ApiRoutes.V1}/admin")]
[Authorize(Policy = AuthPolicies.AdminAny)]
[Produces("application/json")]
public sealed class AdminPoojasController(AdminPoojaService admin) : ControllerBase
{
    /// <summary>All poojas (inactive included) with places and open bookings.</summary>
    [HttpGet("poojas")]
    [ProducesResponseType<IReadOnlyList<AdminPoojaDto>>(StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<AdminPoojaDto>>> List(CancellationToken cancellationToken) =>
        Ok(await admin.ListAsync(User.GetAstrologerId(), cancellationToken));

    /// <summary>One pooja.</summary>
    /// <response code="404">Not found.</response>
    [HttpGet("poojas/{id:guid}")]
    [ProducesResponseType<AdminPoojaDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    public async Task<ActionResult<AdminPoojaDto>> Get(Guid id, CancellationToken cancellationToken) =>
        Ok(await admin.GetAsync(User.GetAstrologerId(), id, cancellationToken));

    /// <summary>Add a pooja (both languages) with its places.</summary>
    [HttpPost("poojas")]
    [ProducesResponseType<AdminPoojaDto>(StatusCodes.Status201Created)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    public async Task<ActionResult<AdminPoojaDto>> Create(SavePoojaRequest request, CancellationToken cancellationToken)
    {
        var created = await admin.CreateAsync(User.GetSubjectId(), User.GetAstrologerId(), request, cancellationToken);
        return CreatedAtAction(nameof(Get), new { id = created.Id }, created);
    }

    /// <summary>Change a pooja: text, price, places, advance on/off and %, cancellation fee %. Bookings already made keep their terms.</summary>
    /// <response code="404">Not found.</response>
    [HttpPut("poojas/{id:guid}")]
    [ProducesResponseType<AdminPoojaDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    public async Task<ActionResult<AdminPoojaDto>> Update(Guid id, SavePoojaRequest request, CancellationToken cancellationToken) =>
        Ok(await admin.UpdateAsync(User.GetSubjectId(), User.GetAstrologerId(), id, request, cancellationToken));

    /// <summary>Bookings: <c>view=awaitingDate</c> (paid, no date yet), <c>view=schedule&amp;from=&amp;to=</c> (by pooja date), or all paid bookings.</summary>
    [HttpGet("pooja-bookings")]
    [ProducesResponseType<PagedResult<AdminPoojaBookingListItem>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    public async Task<ActionResult<PagedResult<AdminPoojaBookingListItem>>> Bookings([FromQuery] AdminPoojaBookingsQuery query, CancellationToken cancellationToken) =>
        Ok(await admin.ListBookingsAsync(User.GetAstrologerId(), query, cancellationToken));

    /// <summary>One booking with the user, participants, payment history and the actions allowed now.</summary>
    /// <response code="404">Not found.</response>
    [HttpGet("pooja-bookings/{id:guid}")]
    [ProducesResponseType<AdminPoojaBookingDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    public async Task<ActionResult<AdminPoojaBookingDto>> Booking(Guid id, CancellationToken cancellationToken) =>
        Ok(await admin.GetBookingAsync(User.GetAstrologerId(), id, cancellationToken));

    /// <summary>Set or move the pooja date (and muhurat time). At least 2 days after booking. The user is notified.</summary>
    /// <response code="400">`pooja.date_too_early`.</response>
    /// <response code="404">Not found.</response>
    /// <response code="409">`pooja.not_schedulable` or `pooja.changed`.</response>
    [HttpPost("pooja-bookings/{id:guid}/schedule")]
    [ProducesResponseType<AdminPoojaBookingDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict, "application/problem+json")]
    public async Task<ActionResult<AdminPoojaBookingDto>> Schedule(Guid id, SchedulePoojaRequest request, CancellationToken cancellationToken) =>
        Ok(await admin.ScheduleAsync(User.GetSubjectId(), User.GetAstrologerId(), id, request, cancellationToken));

    /// <summary>Mark completed (on or after the date). A balance still due needs an override reason, which is audited. The user is told the certificate is ready.</summary>
    /// <response code="404">Not found.</response>
    /// <response code="409">`pooja.not_completable`, `pooja.not_yet`, `pooja.balance_due` or `pooja.changed`.</response>
    [HttpPost("pooja-bookings/{id:guid}/complete")]
    [ProducesResponseType<AdminPoojaBookingDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict, "application/problem+json")]
    public async Task<ActionResult<AdminPoojaBookingDto>> Complete(Guid id, CompletePoojaRequest request, CancellationToken cancellationToken) =>
        Ok(await admin.CompleteAsync(User.GetSubjectId(), User.GetAstrologerId(), id, request, cancellationToken));

    /// <summary>Cancel a booking that is not completed. Refunds everything paid, or keeps the cancellation fee when asked.</summary>
    /// <response code="404">Not found.</response>
    /// <response code="409">`pooja.not_cancellable`.</response>
    [HttpPost("pooja-bookings/{id:guid}/cancel")]
    [ProducesResponseType<AdminPoojaBookingDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict, "application/problem+json")]
    public async Task<ActionResult<AdminPoojaBookingDto>> Cancel(Guid id, AdminCancelPoojaRequest request, CancellationToken cancellationToken) =>
        Ok(await admin.CancelAsync(User.GetSubjectId(), User.GetAstrologerId(), id, request, cancellationToken));

    /// <summary>Team notes (not shown to the user).</summary>
    /// <response code="404">Not found.</response>
    [HttpPut("pooja-bookings/{id:guid}/notes")]
    [ProducesResponseType<AdminPoojaBookingDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    public async Task<ActionResult<AdminPoojaBookingDto>> Notes(Guid id, UpdatePoojaNotesRequest request, CancellationToken cancellationToken) =>
        Ok(await admin.UpdateNotesAsync(User.GetSubjectId(), User.GetAstrologerId(), id, request, cancellationToken));

    /// <summary>The certificate (printable HTML), once completed.</summary>
    /// <response code="404">Not found.</response>
    /// <response code="409">`pooja.certificate_unavailable`.</response>
    [HttpGet("pooja-bookings/{id:guid}/certificate")]
    [Produces("text/html")]
    [ProducesResponseType<string>(StatusCodes.Status200OK, "text/html")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict, "application/problem+json")]
    public async Task<IActionResult> Certificate(Guid id, CancellationToken cancellationToken) =>
        Content(await admin.GetCertificateHtmlAsync(User.GetAstrologerId(), id, cancellationToken), "text/html; charset=utf-8");
}
