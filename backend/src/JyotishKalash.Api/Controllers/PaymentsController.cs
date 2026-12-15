using JyotishKalash.Api.Auth;
using JyotishKalash.Api.Http;
using JyotishKalash.Application.Common;
using JyotishKalash.Application.Payments;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace JyotishKalash.Api.Controllers;

/// <summary>
/// Paying with Razorpay: create an order, open checkout in the app, then verify. A payment counts only after the server
/// checks Razorpay's signature (or a verified webhook arrives) — never because the app says so.
/// </summary>
[ApiController]
[Route($"{ApiRoutes.V1}/payments")]
[Authorize(Policy = AuthPolicies.UserOnly)]
[EnableRateLimiting(RateLimitPolicies.Payments)]
[Produces("application/json")]
public sealed class PaymentsController(PaymentService payments) : ControllerBase
{
    /// <summary>Start a payment. The amount comes from the server (e.g. the booking's price), never from the app.</summary>
    /// <response code="404">Purpose not found (or not mine).</response>
    /// <response code="409">`payment.not_payable` (hold expired, cancelled), `payment.already_paid` or `payment.in_progress`.</response>
    /// <response code="502">`payment.provider_unavailable`.</response>
    /// <response code="503">`payment.not_configured`.</response>
    [HttpPost]
    [ProducesResponseType<CheckoutDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status502BadGateway, "application/problem+json")]
    public async Task<ActionResult<CheckoutDto>> Create(CreatePaymentRequest request, CancellationToken cancellationToken) =>
        Ok(await payments.CreateAsync(User.GetSubjectId(), request, cancellationToken));

    /// <summary>Send what Razorpay Checkout returned. On a valid signature the payment is captured and the booking confirmed.</summary>
    /// <response code="400">`payment.invalid_signature` or validation errors.</response>
    /// <response code="404">No such order for me.</response>
    [HttpPost("verify")]
    [ProducesResponseType<MyPaymentDetailDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    public async Task<ActionResult<MyPaymentDetailDto>> Verify(VerifyPaymentRequest request, CancellationToken cancellationToken) =>
        Ok(await payments.VerifyAsync(User.GetSubjectId(), request, cancellationToken));

    /// <summary>
    /// Ask the server to check an unfinished payment with Razorpay, e.g. when the app was closed during checkout. Settles
    /// it if Razorpay captured it.
    /// </summary>
    /// <response code="404">Not found (or not mine).</response>
    [HttpPost("{id:guid}/check")]
    [ProducesResponseType<MyPaymentDetailDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    public async Task<ActionResult<MyPaymentDetailDto>> Check(Guid id, CancellationToken cancellationToken) =>
        Ok(await payments.CheckAsync(User.GetSubjectId(), id, cancellationToken));
}

/// <summary>My payment history.</summary>
[ApiController]
[Route($"{ApiRoutes.V1}/me/payments")]
[Authorize(Policy = AuthPolicies.UserOnly)]
[Produces("application/json")]
public sealed class MyPaymentsController(PaymentService payments) : ControllerBase
{
    /// <summary>My payments, newest first (orders never attempted are left out).</summary>
    [HttpGet]
    [ProducesResponseType<PagedResult<MyPaymentDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    public async Task<ActionResult<PagedResult<MyPaymentDto>>> List([FromQuery] MyPaymentsQuery query, CancellationToken cancellationToken) =>
        Ok(await payments.ListMineAsync(User.GetSubjectId(), query, cancellationToken));

    /// <summary>One payment with its receipt details and refunds.</summary>
    /// <response code="404">Not found (or not mine).</response>
    [HttpGet("{id:guid}")]
    [ProducesResponseType<MyPaymentDetailDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    public async Task<ActionResult<MyPaymentDetailDto>> Get(Guid id, CancellationToken cancellationToken) =>
        Ok(await payments.GetMineAsync(User.GetSubjectId(), id, cancellationToken));
}
