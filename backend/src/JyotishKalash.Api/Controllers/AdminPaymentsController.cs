using JyotishKalash.Api.Auth;
using JyotishKalash.Api.Http;
using JyotishKalash.Application.Common;
using JyotishKalash.Application.Payments;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace JyotishKalash.Api.Controllers;

/// <summary>Payments and refunds. Any admin can look; only the owner can refund. Every refund is audited.</summary>
[ApiController]
[Route($"{ApiRoutes.V1}/admin/payments")]
[Authorize(Policy = AuthPolicies.AdminAny)]
[Produces("application/json")]
public sealed class AdminPaymentsController(AdminPaymentService admin) : ControllerBase
{
    /// <summary>Payments by created date (IST), status, purpose and search (receipt, Razorpay id, name or phone digits).</summary>
    [HttpGet]
    [ProducesResponseType<PagedResult<AdminPaymentListItem>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    public async Task<ActionResult<PagedResult<AdminPaymentListItem>>> List([FromQuery] AdminPaymentsQuery query, CancellationToken cancellationToken) =>
        Ok(await admin.ListAsync(query, cancellationToken));

    /// <summary>Received, refunded and net per IST day, plus today and this month (dashboard cards).</summary>
    [HttpGet("summary")]
    [ProducesResponseType<PaymentSummaryDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    public async Task<ActionResult<PaymentSummaryDto>> Summary([FromQuery] PaymentSummaryQuery query, CancellationToken cancellationToken) =>
        Ok(await admin.SummaryAsync(query, cancellationToken));

    /// <summary>One payment with Razorpay ids and refunds.</summary>
    /// <response code="404">Not found.</response>
    [HttpGet("{id:guid}")]
    [ProducesResponseType<AdminPaymentDetail>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    public async Task<ActionResult<AdminPaymentDetail>> Get(Guid id, CancellationToken cancellationToken) =>
        Ok(await admin.GetAsync(id, cancellationToken));

    /// <summary>Refund fully (no amount) or partly. Owner only. The status changes to refunded once Razorpay processes it.</summary>
    /// <response code="403">Not the owner.</response>
    /// <response code="404">Not found.</response>
    /// <response code="409">`payment.not_refundable`, `payment.nothing_to_refund`, `payment.refund_too_large` or `payment.busy`.</response>
    /// <response code="502">`payment.refund_failed`: Razorpay refused (the reason is in `detail`).</response>
    [HttpPost("{id:guid}/refunds")]
    [Authorize(Policy = AuthPolicies.OwnerOnly)]
    [ProducesResponseType<AdminPaymentDetail>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status403Forbidden, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status502BadGateway, "application/problem+json")]
    public async Task<ActionResult<AdminPaymentDetail>> Refund(Guid id, CreateRefundRequest request, CancellationToken cancellationToken) =>
        Ok(await admin.RefundAsync(User.GetSubjectId(), id, request, cancellationToken));
}
