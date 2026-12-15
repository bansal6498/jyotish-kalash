using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using JyotishKalash.Application.Astrology;
using JyotishKalash.Application.Common;
using JyotishKalash.Application.Notifications;
using JyotishKalash.Application.Users;
using JyotishKalash.Domain.Auditing;
using JyotishKalash.Domain.Payments;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace JyotishKalash.Application.Payments;

/// <summary>
/// One payment flow for every purpose: price on the server → Razorpay order → app checkout → signature check (or
/// verified webhook, or reconciliation) → capture → purpose handler. Only the caller that moves a payment to Captured
/// calls the handler, so it runs once; a stuck fulfilment is retried by <see cref="ReconcileAsync"/>.
/// </summary>
public sealed partial class PaymentService(
    IAppDbContext db,
    IRazorpayClient razorpay,
    IEnumerable<IPaymentPurposeHandler> handlers,
    RefundService refunds,
    IInvoiceNumbers invoices,
    IAuditLogger audit,
    IOptions<PaymentOptions> options,
    IOptions<AstrologyOptions> astrology,
    TimeProvider timeProvider,
    ILogger<PaymentService> logger,
    INotificationEvents events)
{
    public const string Provider = "razorpay";

    private readonly TimeZoneInfo _zone = TimeZoneInfo.FindSystemTimeZoneById(astrology.Value.HomeTimeZoneId);

    private DateTimeOffset Now => timeProvider.GetUtcNow();

    // ---------- App ----------

    /// <summary>Prices the purpose and returns a Razorpay order for checkout. An unpaid order for the same price is reused.</summary>
    public async Task<CheckoutDto> CreateAsync(Guid userId, CreatePaymentRequest request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);
        EnsureConfigured();

        var user = await CurrentUser.GetActiveAsync(db, userId, cancellationToken);
        var handler = Handler(request.PurposeType);
        var quote = await handler.QuoteAsync(userId, request.PurposeId, cancellationToken);

        var existing = await db.Payments
            .Where(p => p.PurposeType == request.PurposeType && p.PurposeId == request.PurposeId)
            .OrderByDescending(p => p.CreatedAt)
            .ToListAsync(cancellationToken);
        if (!handler.AllowsSeveralPayments && existing.Any(p => p.IsPaid))
        {
            throw new ConflictException("payment.already_paid", "This has already been paid.");
        }

        // A part payment that is captured but not yet applied would still be quoted again; wait for it to settle.
        if (existing.Any(p => p.Status == PaymentStatus.Authorized
            || (handler.AllowsSeveralPayments && p.Status == PaymentStatus.Captured && p.FulfilledAt == null)))
        {
            throw new ConflictException("payment.in_progress", "A payment for this is being processed. Check again in a minute.");
        }

        var payment = existing.FirstOrDefault(p => p.UserId == userId && p.AmountPaise == quote.AmountPaise
            && p.Status is PaymentStatus.Created or PaymentStatus.Failed && p.CreatedAt > Now.AddHours(-1));
        if (payment is null)
        {
            var id = Guid.CreateVersion7();
            var receipt = id.ToString("N");
            RazorpayOrder order;
            try
            {
                order = await razorpay.CreateOrderAsync(quote.AmountPaise, "INR", receipt, new Dictionary<string, string>
                {
                    ["paymentId"] = receipt,
                    ["purposeType"] = request.PurposeType.ToString(),
                    ["purposeId"] = request.PurposeId.ToString(),
                }, cancellationToken);
            }
            catch (RazorpayException ex)
            {
                LogOrderFailed(ex);
                throw new AppException(502, "payment.provider_unavailable", "Payments are not available right now. Please try again.");
            }

            payment = new Payment
            {
                Id = id,
                UserId = userId,
                PurposeType = request.PurposeType,
                PurposeId = request.PurposeId,
                AmountPaise = quote.AmountPaise,
                Description = quote.Description,
                RazorpayOrderId = order.Id,
            };
            db.Payments.Add(payment);
            audit.Record(ActorType.User, userId, "payment.create", nameof(Payment), payment.Id.ToString(),
                new { payment.PurposeType, payment.PurposeId, payment.AmountPaise, orderId = order.Id });
            await db.SaveChangesAsync(cancellationToken);
        }

        return new CheckoutDto(payment.Id, options.Value.KeyId, payment.RazorpayOrderId, payment.AmountPaise, payment.Currency,
            options.Value.CheckoutName, payment.Description, new CheckoutPrefillDto(user.Name, user.Email, user.PhoneNumber));
    }

    /// <summary>Checks the checkout signature against the order id we stored. Only a valid signature settles the payment.</summary>
    public async Task<MyPaymentDetailDto> VerifyAsync(Guid userId, VerifyPaymentRequest request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);
        EnsureConfigured();

        var payment = await db.Payments.FirstOrDefaultAsync(p => p.RazorpayOrderId == request.RazorpayOrderId && p.UserId == userId, cancellationToken)
            ?? throw new NotFoundException(nameof(Payment));
        if (!RazorpaySignature.IsValidPayment(payment.RazorpayOrderId, request.RazorpayPaymentId, request.RazorpaySignature, options.Value.KeySecret))
        {
            audit.Record(ActorType.User, userId, "payment.verify_failed", nameof(Payment), payment.Id.ToString(), new { razorpayPaymentId = request.RazorpayPaymentId });
            await db.SaveChangesAsync(cancellationToken);
            throw new AppException(400, "payment.invalid_signature", "The payment could not be verified.");
        }

        await SettleCapturedAsync(payment.Id, request.RazorpayPaymentId, null, cancellationToken);
        return await GetMineAsync(userId, payment.Id, cancellationToken);
    }

    /// <summary>Asks Razorpay about an unsettled payment (e.g. the app was closed during checkout) and settles it.</summary>
    public async Task<MyPaymentDetailDto> CheckAsync(Guid userId, Guid paymentId, CancellationToken cancellationToken)
    {
        var payment = await db.Payments.AsNoTracking().FirstOrDefaultAsync(p => p.Id == paymentId && p.UserId == userId, cancellationToken)
            ?? throw new NotFoundException(nameof(Payment));
        if (!payment.IsPaid && options.Value.IsConfigured)
        {
            try
            {
                await RefreshFromRazorpayAsync(payment.Id, cancellationToken);
            }
            catch (RazorpayException ex)
            {
                LogCheckFailed(ex, payment.Id);
            }
        }

        return await GetMineAsync(userId, paymentId, cancellationToken);
    }

    public async Task<PagedResult<MyPaymentDto>> ListMineAsync(Guid userId, MyPaymentsQuery query, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(query);

        var mine = db.Payments.AsNoTracking().Where(p => p.UserId == userId && p.Status != PaymentStatus.Created);
        var total = await mine.CountAsync(cancellationToken);
        var page = await mine.OrderByDescending(p => p.CreatedAt)
            .Skip((query.Page - 1) * query.PageSize).Take(query.PageSize)
            .Include(p => p.Refunds)
            .ToListAsync(cancellationToken);
        return new PagedResult<MyPaymentDto>(page.Select(ToMyDto).ToList(), query.Page, query.PageSize, total);
    }

    public async Task<MyPaymentDetailDto> GetMineAsync(Guid userId, Guid paymentId, CancellationToken cancellationToken)
    {
        var payment = await db.Payments.AsNoTracking().Include(p => p.Refunds)
            .FirstOrDefaultAsync(p => p.Id == paymentId && p.UserId == userId, cancellationToken)
            ?? throw new NotFoundException(nameof(Payment));
        ReceiptDto? receipt = null;
        if (payment.InvoiceNumber is not null)
        {
            var seller = await db.AppSettings.AsNoTracking().OrderBy(s => s.CreatedAt).FirstOrDefaultAsync(cancellationToken);
            receipt = new ReceiptDto(payment.InvoiceNumber, seller?.InvoiceLegalName, seller?.InvoiceAddress, seller?.Gstin);
        }

        return new MyPaymentDetailDto(
            ToMyDto(payment),
            receipt,
            payment.Refunds.OrderByDescending(r => r.CreatedAt)
                .Select(r => new MyRefundDto(r.AmountPaise, r.Status, InZone(r.CreatedAt), r.ProcessedAt is { } at ? InZone(at) : null))
                .ToList());
    }

    // ---------- Webhooks ----------

    /// <summary>
    /// Verifies <c>X-Razorpay-Signature</c> over the raw body, stores the event once (by <c>x-razorpay-event-id</c>) and
    /// processes it. Returns false for a replay. Processing errors are kept on the event and retried by the job.
    /// </summary>
    public async Task<bool> ReceiveWebhookAsync(byte[] rawBody, string? signature, string? eventId, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(rawBody);

        var secret = options.Value.WebhookSecret;
        if (string.IsNullOrEmpty(secret))
        {
            throw new AppException(503, "payment.webhook_not_configured", "Webhooks are not configured.");
        }

        if (!RazorpaySignature.IsValidWebhook(rawBody, signature, secret))
        {
            throw new AppException(400, "payment.invalid_signature", "The webhook signature is not valid.");
        }

        string eventType;
        try
        {
            using var doc = JsonDocument.Parse(rawBody);
            eventType = doc.RootElement.GetProperty("event").GetString() ?? throw new JsonException("No event name.");
        }
        catch (Exception ex) when (ex is JsonException or KeyNotFoundException or InvalidOperationException)
        {
            throw new AppException(400, "payment.invalid_payload", "The webhook body is not a Razorpay event.");
        }

        var id = string.IsNullOrWhiteSpace(eventId) ? "sha256:" + Convert.ToHexStringLower(SHA256.HashData(rawBody)) : eventId.Trim();
        if (id.Length > 100 || await db.WebhookEvents.AnyAsync(e => e.Provider == Provider && e.EventId == id, cancellationToken))
        {
            return false;
        }

        var evt = new WebhookEvent
        {
            Provider = Provider,
            EventId = id,
            EventType = eventType.Length > 50 ? eventType[..50] : eventType,
            PayloadJson = WebhookPayloadRedactor.Redact(Encoding.UTF8.GetString(rawBody)), // no payer contact, email, UPI id or card details
            ReceivedAt = Now,
        };
        db.WebhookEvents.Add(evt);
        try
        {
            await db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException)
        {
            // The same event arrived twice at the same moment; the other request stored it.
            db.ClearChangeTracker();
            return false;
        }

        await ProcessEventAsync(evt.Id, cancellationToken);
        return true;
    }

    /// <summary>Processes one stored event; failures are recorded on the event, not thrown.</summary>
    public async Task<bool> ProcessEventAsync(Guid webhookEventId, CancellationToken cancellationToken)
    {
        var evt = await db.WebhookEvents.AsNoTracking().FirstAsync(e => e.Id == webhookEventId, cancellationToken);
        if (evt.ProcessedAt is not null)
        {
            return true;
        }

        string? error = null;
        try
        {
            await HandleEventAsync(evt.EventType, evt.PayloadJson, cancellationToken);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            error = ex.Message.Length > 1000 ? ex.Message[..1000] : ex.Message;
            LogEventFailed(ex, evt.EventType, evt.Id);
            AppMetrics.WebhookFailures.Add(1, new KeyValuePair<string, object?>("event", evt.EventType));
        }

        db.ClearChangeTracker();
        var stored = await db.WebhookEvents.FirstAsync(e => e.Id == webhookEventId, cancellationToken);
        stored.Attempts++;
        stored.Error = error;
        stored.ProcessedAt = error is null ? Now : null;
        await db.SaveChangesAsync(cancellationToken);
        return error is null;
    }

    private async Task HandleEventAsync(string eventType, string payloadJson, CancellationToken cancellationToken)
    {
        using var doc = JsonDocument.Parse(payloadJson);
        var payload = doc.RootElement.GetProperty("payload");
        switch (eventType)
        {
            case "payment.authorized" or "payment.captured" or "payment.failed" or "order.paid":
                var attempt = RazorpayEntities.ParsePayment(payload.GetProperty("payment").GetProperty("entity"));
                var paymentId = await db.Payments.AsNoTracking()
                    .Where(p => p.RazorpayOrderId == attempt.OrderId).Select(p => (Guid?)p.Id).FirstOrDefaultAsync(cancellationToken);
                if (paymentId is { } id)
                {
                    await ApplyAttemptAsync(id, attempt, cancellationToken);
                }

                break;
            case "refund.created" or "refund.processed" or "refund.failed":
                await refunds.ApplyRazorpayRefundAsync(RazorpayEntities.ParseRefund(payload.GetProperty("refund").GetProperty("entity")), cancellationToken);
                break;
        }
    }

    // ---------- Reconciliation ----------

    /// <summary>
    /// The safety net, run every <see cref="PaymentOptions.ReconcileIntervalMinutes"/>: settles unsettled payments older
    /// than <see cref="PaymentOptions.ReconcileAfterMinutes"/> from Razorpay, finishes stuck fulfilments, retries refunds
    /// and webhook events that failed.
    /// </summary>
    public async Task<ReconcileResult> ReconcileAsync(CancellationToken cancellationToken)
    {
        var now = Now;
        var o = options.Value;
        var olderThan = now.AddMinutes(-o.ReconcileAfterMinutes);
        var window = now.AddHours(-o.ReconcileWindowHours);

        var checkedCount = 0;
        var settled = 0;
        if (o.IsConfigured)
        {
            var open = await db.Payments.AsNoTracking()
                .Where(p => (p.Status == PaymentStatus.Created || p.Status == PaymentStatus.Authorized || p.Status == PaymentStatus.Failed)
                    && p.CreatedAt <= olderThan && p.CreatedAt >= window
                    // Every run for the first two hours, then every two hours until the window ends.
                    && (p.LastCheckedAt == null || p.CreatedAt >= now.AddHours(-2) || p.LastCheckedAt <= now.AddHours(-2)))
                .OrderBy(p => p.CreatedAt).Select(p => p.Id).Take(200).ToListAsync(cancellationToken);
            foreach (var id in open)
            {
                try
                {
                    checkedCount++;
                    settled += await RefreshFromRazorpayAsync(id, cancellationToken) ? 1 : 0;
                }
                catch (Exception ex) when (ex is RazorpayException or DbUpdateException)
                {
                    db.ClearChangeTracker();
                    LogCheckFailed(ex, id);
                }
            }
        }

        var stuck = await db.Payments.AsNoTracking()
            .Where(p => (p.Status == PaymentStatus.Captured || p.Status == PaymentStatus.PartiallyRefunded || p.Status == PaymentStatus.Refunded)
                && p.FulfilledAt == null && p.CapturedAt <= now.AddMinutes(-2))
            .Select(p => p.Id).Take(100).ToListAsync(cancellationToken);
        foreach (var id in stuck)
        {
            try
            {
                await FulfilAsync(id, cancellationToken);
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                db.ClearChangeTracker();
                LogFulfilFailed(ex, id);
            }
        }

        var refundsSettled = o.IsConfigured ? await refunds.RetryPendingAsync(cancellationToken) : 0;

        var events = await db.WebhookEvents.AsNoTracking()
            .Where(e => e.ProcessedAt == null && e.Attempts < 10 && e.ReceivedAt <= now.AddMinutes(-1))
            .OrderBy(e => e.ReceivedAt).Select(e => e.Id).Take(100).ToListAsync(cancellationToken);
        var eventsProcessed = 0;
        foreach (var id in events)
        {
            eventsProcessed += await ProcessEventAsync(id, cancellationToken) ? 1 : 0;
        }

        return new ReconcileResult(checkedCount, settled, stuck.Count, refundsSettled, eventsProcessed);
    }

    /// <summary>Reads every attempt on the payment's order and applies the best one. True if the payment got captured.</summary>
    private async Task<bool> RefreshFromRazorpayAsync(Guid paymentId, CancellationToken cancellationToken)
    {
        var payment = await db.Payments.AsNoTracking().FirstAsync(p => p.Id == paymentId, cancellationToken);
        var attempts = await razorpay.GetOrderPaymentsAsync(payment.RazorpayOrderId, cancellationToken);
        var best = attempts.FirstOrDefault(a => a.Captured || a.Status is "captured" or "refunded")
            ?? attempts.FirstOrDefault(a => a.Status == "authorized")
            ?? attempts.Where(a => a.Status == "failed").OrderByDescending(a => a.CreatedAt).FirstOrDefault();

        if (best is not null)
        {
            await ApplyAttemptAsync(paymentId, best, cancellationToken);
        }

        db.ClearChangeTracker();
        var fresh = await db.Payments.FirstAsync(p => p.Id == paymentId, cancellationToken);
        fresh.LastCheckedAt = Now;
        await db.SaveChangesAsync(cancellationToken);
        return fresh.IsPaid && !payment.IsPaid;
    }

    // ---------- Settling ----------

    /// <summary>Applies what Razorpay says about one attempt on the order.</summary>
    private async Task ApplyAttemptAsync(Guid paymentId, RazorpayPayment attempt, CancellationToken cancellationToken)
    {
        if (attempt.Captured || attempt.Status is "captured" or "refunded")
        {
            await SettleCapturedAsync(paymentId, attempt.Id, attempt.Method, cancellationToken);
            return;
        }

        var payment = await db.Payments.FirstAsync(p => p.Id == paymentId, cancellationToken);
        if (payment.IsPaid)
        {
            return;
        }

        switch (attempt.Status)
        {
            case "authorized" when payment.Status is PaymentStatus.Created or PaymentStatus.Failed:
                payment.Status = PaymentStatus.Authorized;
                payment.RazorpayPaymentId = attempt.Id;
                payment.Method = attempt.Method;
                payment.FailureReason = null;
                break;
            case "failed" when payment.Status is PaymentStatus.Created or PaymentStatus.Failed:
                payment.Status = PaymentStatus.Failed;
                payment.RazorpayPaymentId = attempt.Id;
                payment.Method = attempt.Method;
                var reason = attempt.ErrorDescription ?? attempt.ErrorCode;
                payment.FailureReason = reason is { Length: > 500 } ? reason[..500] : reason;
                break;
            default:
                return;
        }

        if (await SaveIgnoringRaceAsync(cancellationToken) && payment.Status == PaymentStatus.Failed)
        {
            await events.PaymentFailedAsync(paymentId, cancellationToken);
        }
    }

    /// <summary>Moves a payment to Captured. Only the caller that wins that change fulfils the purpose.</summary>
    private async Task SettleCapturedAsync(Guid paymentId, string razorpayPaymentId, string? method, CancellationToken cancellationToken)
    {
        var payment = await db.Payments.FirstAsync(p => p.Id == paymentId, cancellationToken);
        if (payment.IsPaid)
        {
            if (method is not null && payment.Method is null)
            {
                payment.Method = method;
                await SaveIgnoringRaceAsync(cancellationToken);
            }

            return;
        }

        payment.Status = PaymentStatus.Captured;
        payment.RazorpayPaymentId = razorpayPaymentId;
        payment.Method = method ?? payment.Method;
        payment.FailureReason = null;
        payment.CapturedAt = Now;
        audit.Record(ActorType.System, null, "payment.captured", nameof(Payment), payment.Id.ToString(),
            new { payment.PurposeType, payment.PurposeId, payment.AmountPaise, razorpayPaymentId });
        if (!await SaveIgnoringRaceAsync(cancellationToken))
        {
            return; // another request captured it first and fulfils it
        }

        await FulfilAsync(paymentId, cancellationToken);
    }

    /// <summary>Gives the receipt number and runs the purpose handler; refunds if the purpose can no longer take the money.</summary>
    private async Task FulfilAsync(Guid paymentId, CancellationToken cancellationToken)
    {
        var payment = await db.Payments.FirstAsync(p => p.Id == paymentId, cancellationToken);
        if (payment.FulfilledAt is not null)
        {
            return;
        }

        if (payment.InvoiceNumber is null)
        {
            payment.InvoiceNumber = await invoices.NextAsync(payment.CapturedAt ?? Now, cancellationToken);
            await db.SaveChangesAsync(cancellationToken);
        }

        var handler = Handler(payment.PurposeType);
        var paidElsewhere = !handler.AllowsSeveralPayments && await db.Payments.AsNoTracking().AnyAsync(p => p.PurposeType == payment.PurposeType && p.PurposeId == payment.PurposeId
            && p.Id != payment.Id && p.FulfilledAt != null && p.RefundRequestedPaise == 0
            && (p.Status == PaymentStatus.Captured || p.Status == PaymentStatus.PartiallyRefunded), cancellationToken);
        var outcome = paidElsewhere
            ? CaptureOutcome.Refund("Already paid by another payment.")
            : await handler.OnCapturedAsync(payment, cancellationToken);

        // The handler may have cleared the change tracker (schedule lock); read the payment again.
        db.ClearChangeTracker();
        payment = await db.Payments.FirstAsync(p => p.Id == paymentId, cancellationToken);
        payment.FulfilledAt = Now;
        audit.Record(ActorType.System, null, outcome.Fulfilled ? "payment.fulfilled" : "payment.not_fulfilled", nameof(Payment), payment.Id.ToString(),
            new { payment.PurposeType, payment.PurposeId, reason = outcome.RefundReason });
        await db.SaveChangesAsync(cancellationToken);

        if (!outcome.Fulfilled)
        {
            await refunds.RefundRemainingAsync(payment.Id, outcome.RefundReason ?? "Could not be fulfilled.", ActorType.System, null, cancellationToken);
        }
    }

    /// <summary>Saves; on a concurrency conflict (another settler won) forgets the changes and returns false.</summary>
    private async Task<bool> SaveIgnoringRaceAsync(CancellationToken cancellationToken)
    {
        try
        {
            await db.SaveChangesAsync(cancellationToken);
            return true;
        }
        catch (DbUpdateConcurrencyException)
        {
            db.ClearChangeTracker();
            return false;
        }
    }

    private IPaymentPurposeHandler Handler(PaymentPurposeType type) =>
        handlers.FirstOrDefault(h => h.PurposeType == type)
        ?? throw new AppException(400, "payment.purpose_unsupported", "This cannot be paid for yet.");

    private void EnsureConfigured()
    {
        if (!options.Value.IsConfigured)
        {
            throw new AppException(503, "payment.not_configured", "Payments are not available right now.");
        }
    }

    private DateTimeOffset InZone(DateTimeOffset instant) => TimeZoneInfo.ConvertTime(instant, _zone);

    private MyPaymentDto ToMyDto(Payment p) => new(
        p.Id, p.PurposeType, p.PurposeId, p.Description, p.AmountPaise, p.Currency, p.Status, p.Method, p.RefundedPaise,
        p.Refunds.Any(r => r.Status == RefundStatus.Pending), p.InvoiceNumber, InZone(p.CreatedAt), p.CapturedAt is { } c ? InZone(c) : null);

    [LoggerMessage(Level = LogLevel.Error, Message = "Creating a Razorpay order failed")]
    private partial void LogOrderFailed(Exception exception);

    [LoggerMessage(Level = LogLevel.Warning, Message = "Checking payment {PaymentId} with Razorpay failed")]
    private partial void LogCheckFailed(Exception exception, Guid paymentId);

    [LoggerMessage(Level = LogLevel.Error, Message = "Fulfilling payment {PaymentId} failed")]
    private partial void LogFulfilFailed(Exception exception, Guid paymentId);

    [LoggerMessage(Level = LogLevel.Warning, Message = "Processing webhook {EventType} ({WebhookEventId}) failed")]
    private partial void LogEventFailed(Exception exception, string eventType, Guid webhookEventId);
}

/// <summary>What one reconciliation run did.</summary>
public sealed record ReconcileResult(int Checked, int Settled, int FulfilmentsRetried, int RefundsSettled, int WebhooksProcessed);

/// <summary>Payments shown next to their purpose (e.g. on a booking).</summary>
public static class PurposePayments
{
    /// <summary>The latest non-abandoned payment of each purpose.</summary>
    public static async Task<Dictionary<Guid, PurposePaymentDto>> GetAsync(IAppDbContext db, PaymentPurposeType type, IReadOnlyCollection<Guid> purposeIds, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(db);
        if (purposeIds.Count == 0)
        {
            return [];
        }

        var rows = await db.Payments.AsNoTracking()
            .Where(p => p.PurposeType == type && purposeIds.Contains(p.PurposeId) && p.Status != PaymentStatus.Created)
            .Select(p => new
            {
                p.PurposeId,
                p.Id,
                p.Status,
                p.AmountPaise,
                p.RefundedPaise,
                p.CreatedAt,
                Pending = p.Refunds.Any(r => r.Status == RefundStatus.Pending),
                Paid = p.Status == PaymentStatus.Captured || p.Status == PaymentStatus.PartiallyRefunded || p.Status == PaymentStatus.Refunded,
            })
            .ToListAsync(cancellationToken);
        return rows.GroupBy(r => r.PurposeId).ToDictionary(
            g => g.Key,
            g =>
            {
                var r = g.OrderByDescending(x => x.Paid).ThenByDescending(x => x.CreatedAt).First();
                return new PurposePaymentDto(r.Id, r.Status, r.AmountPaise, r.RefundedPaise, r.Pending);
            });
    }
}
