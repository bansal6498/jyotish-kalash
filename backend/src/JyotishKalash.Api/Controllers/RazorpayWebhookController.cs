using JyotishKalash.Api.Http;
using JyotishKalash.Application.Payments;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace JyotishKalash.Api.Controllers;

/// <summary>Razorpay webhooks. Set this URL and a webhook secret on the Razorpay Dashboard.</summary>
[ApiController]
[Route($"{ApiRoutes.V1}/webhooks/razorpay")]
[AllowAnonymous]
[Produces("application/json")]
public sealed class RazorpayWebhookController(PaymentService payments) : ControllerBase
{
    private const int MaxBodyBytes = 256 * 1024;

    /// <summary>
    /// Receives <c>payment.*</c>, <c>order.paid</c> and <c>refund.*</c> events. The <c>X-Razorpay-Signature</c> header is
    /// checked over the raw body with the webhook secret; each <c>x-razorpay-event-id</c> is processed once (replays
    /// get 200 too, so Razorpay stops retrying).
    /// </summary>
    /// <response code="200">Stored (or already seen).</response>
    /// <response code="400">`payment.invalid_signature` or `payment.invalid_payload`.</response>
    [HttpPost]
    [RequestSizeLimit(MaxBodyBytes)]
    [Consumes("application/json")]
    [ProducesResponseType<WebhookAck>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    public async Task<ActionResult<WebhookAck>> Receive(CancellationToken cancellationToken)
    {
        // The signature covers the exact bytes Razorpay sent, so the body is read raw, never re-serialised.
        using var buffer = new MemoryStream();
        await Request.Body.CopyToAsync(buffer, cancellationToken);
        var isNew = await payments.ReceiveWebhookAsync(
            buffer.ToArray(),
            Request.Headers["X-Razorpay-Signature"].ToString(),
            Request.Headers["x-razorpay-event-id"].ToString(),
            cancellationToken);
        return Ok(new WebhookAck(isNew));
    }
}

/// <summary>Webhook reply.</summary>
/// <param name="Processed">False when the event had already been received.</param>
public sealed record WebhookAck(bool Processed);
