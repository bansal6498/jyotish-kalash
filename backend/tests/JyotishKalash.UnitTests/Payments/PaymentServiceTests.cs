using JyotishKalash.UnitTests.Notifications;
using System.Diagnostics.Metrics;
using System.Text;
using System.Text.Json;
using JyotishKalash.Application.Astrology;
using JyotishKalash.Application.Common;
using JyotishKalash.Application.Consultations;
using JyotishKalash.Application.Payments;
using JyotishKalash.Domain.Astrologers;
using JyotishKalash.Domain.Consultations;
using JyotishKalash.Domain.Payments;
using JyotishKalash.Domain.Users;
using JyotishKalash.Infrastructure.Consultations;
using JyotishKalash.Infrastructure.Payments;
using JyotishKalash.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Microsoft.Extensions.Time.Testing;

namespace JyotishKalash.UnitTests.Payments;

public sealed class PaymentServiceTests
{
    private const string KeySecret = "EnLs21M47BllR3X8PSFtjtbd";
    private const string WebhookSecret = "whsec_test_123";
    private static readonly TimeSpan Ist = TimeSpan.FromMinutes(330);
    private static readonly string[] PaymentContains = ["payment"];
    private static readonly string[] RefundContains = ["refund"];

    // Monday 2026-12-07 06:00 IST.
    private static readonly DateTimeOffset Start = new(2026, 12, 7, 6, 0, 0, Ist);

    private readonly CancellationToken _ct = TestContext.Current.CancellationToken;
    private readonly FakeTimeProvider _clock = new(Start);
    private readonly FakeRazorpay _razorpay = new();
    private readonly AppDbContext _db;
    private readonly Guid _astrologerId;
    private readonly Guid _typeId;
    private readonly Guid _alice;
    private readonly Guid _bob;
    private readonly Guid _ownerId = Guid.NewGuid();
    private readonly PaymentOptions _options = new() { KeyId = "rzp_test_abc", KeySecret = KeySecret, WebhookSecret = WebhookSecret };

    public PaymentServiceTests()
    {
        _db = TestDb.Create(_clock);
        var astrologer = new Astrologer { DisplayNameEn = "Pt. Sharma", DisplayNameHi = "पं. शर्मा", Languages = ["hi"] };
        _db.Astrologers.Add(astrologer);
        _astrologerId = astrologer.Id;
        _db.BookingSettings.Add(new BookingSettings { AstrologerId = _astrologerId });
        _db.AvailabilityRules.AddRange(Enum.GetValues<DayOfWeek>().Select(d => new AvailabilityRule
        {
            AstrologerId = _astrologerId,
            DayOfWeek = d,
            StartTime = new TimeOnly(10, 0),
            EndTime = new TimeOnly(19, 0),
        }));
        var type = new ConsultationType { AstrologerId = _astrologerId, NameEn = "Video", NameHi = "वीडियो", DurationMinutes = 30, Mode = ConsultationMode.Video, PricePaise = 2100_00 };
        _db.ConsultationTypes.Add(type);
        _typeId = type.Id;
        _alice = AddUser("+919800000001", "Alice");
        _bob = AddUser("+919800000002", "Bob");
        _db.SaveChanges();
    }

    private Guid AddUser(string phone, string name)
    {
        var user = new User { PhoneNumber = phone, FirebaseUid = "uid" + phone, Name = name };
        _db.Users.Add(user);
        return user.Id;
    }

    // ---------- Wiring ----------

    private readonly RecordingEvents Events = new();

    private ConsultationScheduler Scheduler() => new(_db, _clock, Options.Create(new AstrologyOptions()));

    private AuditLogger Audit() => new(_db, _clock);

    private RefundService Refunds() => new(_db, _razorpay, Audit(), _clock, NullLogger<RefundService>.Instance, Events);

    private ConsultationService Consultations() => new(_db, Scheduler(), new SqlScheduleLock(_db), Audit(), Refunds(), Events);

    private AdminConsultationService AdminConsultations() => new(_db, Scheduler(), Audit(), Refunds(), Events);

    private PaymentService Payments() => new(
        _db, _razorpay,
        [new ConsultationPaymentHandler(_db, Scheduler(), new SqlScheduleLock(_db), Audit(), Events)],
        Refunds(),
        new SqlInvoiceNumbers(_db, Options.Create(_options), Options.Create(new AstrologyOptions())),
        Audit(), Options.Create(_options), Options.Create(new AstrologyOptions()), _clock, NullLogger<PaymentService>.Instance, Events);

    private AdminPaymentService AdminPayments() => new(_db, Refunds(), Options.Create(new AstrologyOptions()), _clock);

    // ---------- Helpers ----------

    private static DateTimeOffset At(int day, int hour, int minute = 0) => new(2026, 12, day, hour, minute, 0, Ist);

    private Task<MyBookingDto> BookAsync(Guid user, DateTimeOffset start) =>
        Consultations().CreateAsync(user, new CreateBookingRequest(_typeId, start, null, null), _ct);

    private Task<CheckoutDto> CheckoutAsync(Guid user, Guid bookingId) =>
        Payments().CreateAsync(user, new CreatePaymentRequest(PaymentPurposeType.Consultation, bookingId), _ct);

    private static string Sign(string orderId, string paymentId) =>
        RazorpaySignature.Compute(Encoding.UTF8.GetBytes($"{orderId}|{paymentId}"), KeySecret);

    /// <summary>Books 10:40 on the 8th and pays it through checkout + verify.</summary>
    private async Task<(MyBookingDto Booking, CheckoutDto Checkout, MyPaymentDetailDto Paid)> BookAndPayAsync(Guid user, DateTimeOffset? start = null)
    {
        var booking = await BookAsync(user, start ?? At(8, 10, 40));
        var checkout = await CheckoutAsync(user, booking.Id);
        var attempt = _razorpay.AddAttempt(checkout.OrderId, checkout.AmountPaise, "captured");
        var paid = await Payments().VerifyAsync(user, new VerifyPaymentRequest(checkout.OrderId, attempt.Id, Sign(checkout.OrderId, attempt.Id)), _ct);
        return (booking, checkout, paid);
    }

    private static byte[] PaymentEvent(string eventName, RazorpayPayment p) => JsonSerializer.SerializeToUtf8Bytes(new
    {
        entity = "event",
        account_id = "acc_T",
        @event = eventName,
        contains = PaymentContains,
        payload = new
        {
            payment = new
            {
                entity = new
                {
                    id = p.Id,
                    entity = "payment",
                    amount = p.Amount,
                    currency = "INR",
                    status = p.Status,
                    order_id = p.OrderId,
                    method = p.Method,
                    captured = p.Captured,
                    error_code = p.ErrorCode,
                    error_description = p.ErrorDescription,
                    created_at = 1765000000,
                },
            },
        },
        created_at = 1765000000,
    });

    private static byte[] RefundEvent(string eventName, RazorpayRefund r) => JsonSerializer.SerializeToUtf8Bytes(new
    {
        entity = "event",
        @event = eventName,
        contains = RefundContains,
        payload = new { refund = new { entity = new { id = r.Id, entity = "refund", amount = r.Amount, currency = "INR", payment_id = r.PaymentId, receipt = r.Receipt, status = r.Status } } },
        created_at = 1765000000,
    });

    private Task<bool> WebhookAsync(byte[] body, string eventId) =>
        Payments().ReceiveWebhookAsync(body, RazorpaySignature.Compute(body, WebhookSecret), eventId, _ct);

    private Task<ConsultationBooking> BookingAsync(Guid id) => _db.ConsultationBookings.AsNoTracking().FirstAsync(b => b.Id == id, _ct);

    private Task<Payment> PaymentAsync(Guid id) => _db.Payments.AsNoTracking().Include(p => p.Refunds).FirstAsync(p => p.Id == id, _ct);

    private Task<int> AuditCountAsync(string action) => _db.AuditLogs.CountAsync(a => a.Action == action, _ct);

    // ---------- Signatures ----------

    [Fact]
    public void Hmac_matches_rfc_4231_test_case_2() =>
        Assert.Equal("5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843",
            RazorpaySignature.Compute("what do ya want for nothing?"u8, "Jefe"));

    [Fact]
    public void Payment_signature_is_hmac_of_order_and_payment_ids()
    {
        // Expected value computed independently (Python hmac/hashlib).
        const string expected = "0d4e745a1838664ad6c9c9902212a32d627d68e917290b0ad5f08ff4561bc50f";

        Assert.True(RazorpaySignature.IsValidPayment("order_IEIaMR65cu6nz3", "pay_IH4NVgf4Dreq1l", expected, KeySecret));
        Assert.True(RazorpaySignature.IsValidPayment("order_IEIaMR65cu6nz3", "pay_IH4NVgf4Dreq1l", expected.ToUpperInvariant(), KeySecret));
        Assert.False(RazorpaySignature.IsValidPayment("order_IEIaMR65cu6nz3", "pay_OTHER", expected, KeySecret));
        Assert.False(RazorpaySignature.IsValidPayment("order_IEIaMR65cu6nz3", "pay_IH4NVgf4Dreq1l", expected, "wrong-secret"));
        Assert.False(RazorpaySignature.IsValidPayment("order_IEIaMR65cu6nz3", "pay_IH4NVgf4Dreq1l", expected[..63], KeySecret));
        Assert.False(RazorpaySignature.IsValidPayment("order_IEIaMR65cu6nz3", "pay_IH4NVgf4Dreq1l", null, KeySecret));
        Assert.False(RazorpaySignature.IsValidPayment("order_IEIaMR65cu6nz3", "pay_IH4NVgf4Dreq1l", expected, string.Empty));
    }

    [Fact]
    public void Webhook_signature_is_hmac_of_the_raw_body()
    {
        var body = """{"entity":"event","event":"payment.captured"}"""u8.ToArray();
        const string expected = "afab959aab684b042f79999eee67e3974f7ed3628acb0aeac7d6fce6210d23fd";

        Assert.True(RazorpaySignature.IsValidWebhook(body, expected, WebhookSecret));
        Assert.False(RazorpaySignature.IsValidWebhook("""{"entity":"event", "event":"payment.captured"}"""u8, expected, WebhookSecret));
    }

    // ---------- Create + verify ----------

    [Fact]
    public async Task Checkout_is_priced_on_the_server_and_reused_until_paid()
    {
        var booking = await BookAsync(_alice, At(8, 10, 40));

        var checkout = await CheckoutAsync(_alice, booking.Id);
        var again = await CheckoutAsync(_alice, booking.Id);

        Assert.Equal(2100_00, checkout.AmountPaise);
        Assert.Equal("rzp_test_abc", checkout.KeyId);
        Assert.Equal("+919800000001", checkout.Prefill.Contact);
        Assert.Equal("Alice", checkout.Prefill.Name);
        Assert.Contains(booking.BookingNumber, checkout.Description, StringComparison.Ordinal);
        Assert.Equal(checkout.OrderId, again.OrderId);
        var order = Assert.Single(_razorpay.Orders);
        Assert.Equal(2100_00, order.Amount);
        Assert.Equal(checkout.PaymentId.ToString("N"), order.Receipt);
        Assert.Equal(booking.Id.ToString(), order.Notes["purposeId"]);
    }

    [Fact]
    public async Task Someone_elses_or_lapsed_booking_cannot_be_paid()
    {
        var booking = await BookAsync(_alice, At(8, 10, 40));

        await Assert.ThrowsAsync<NotFoundException>(() => CheckoutAsync(_bob, booking.Id));
        _clock.Advance(TimeSpan.FromMinutes(11));
        var ex = await Assert.ThrowsAsync<ConflictException>(() => CheckoutAsync(_alice, booking.Id));
        Assert.Equal("payment.not_payable", ex.Code);
        Assert.Empty(_razorpay.Orders);
    }

    [Fact]
    public async Task Payments_are_off_without_keys()
    {
        _options.KeyId = string.Empty;
        _options.KeySecret = string.Empty;
        var booking = await BookAsync(_alice, At(8, 10, 40));

        var ex = await Assert.ThrowsAsync<AppException>(() => CheckoutAsync(_alice, booking.Id));
        Assert.Equal(503, ex.StatusCode);
    }

    [Fact]
    public async Task A_faked_success_without_a_valid_signature_confirms_nothing()
    {
        var booking = await BookAsync(_alice, At(8, 10, 40));
        var checkout = await CheckoutAsync(_alice, booking.Id);
        var attempt = _razorpay.AddAttempt(checkout.OrderId, checkout.AmountPaise, "captured");

        // Signature for a different payment id, and one made with the wrong secret.
        var forged = RazorpaySignature.Compute(Encoding.UTF8.GetBytes($"{checkout.OrderId}|{attempt.Id}"), "rzp_test_abc");
        var ex1 = await Assert.ThrowsAsync<AppException>(() => Payments().VerifyAsync(_alice,
            new VerifyPaymentRequest(checkout.OrderId, attempt.Id, Sign(checkout.OrderId, "pay_other")), _ct));
        var ex2 = await Assert.ThrowsAsync<AppException>(() => Payments().VerifyAsync(_alice,
            new VerifyPaymentRequest(checkout.OrderId, attempt.Id, forged), _ct));

        Assert.Equal("payment.invalid_signature", ex1.Code);
        Assert.Equal(400, ex2.StatusCode);
        Assert.Equal(BookingStatus.PendingPayment, (await BookingAsync(booking.Id)).Status);
        Assert.Equal(PaymentStatus.Created, (await PaymentAsync(checkout.PaymentId)).Status);
        Assert.Equal(2, await AuditCountAsync("payment.verify_failed"));
    }

    [Fact]
    public async Task Verify_captures_confirms_the_booking_and_numbers_the_receipt()
    {
        var (booking, checkout, paid) = await BookAndPayAsync(_alice);

        Assert.Equal(PaymentStatus.Captured, paid.Payment.Status);
        Assert.Equal("JK/2026-27/000001", paid.Payment.InvoiceNumber);
        Assert.Equal("JK/2026-27/000001", paid.Receipt!.InvoiceNumber);
        var stored = await BookingAsync(booking.Id);
        Assert.Equal(BookingStatus.Confirmed, stored.Status);
        Assert.Null(stored.HoldExpiresAt);
        Assert.NotNull((await PaymentAsync(checkout.PaymentId)).FulfilledAt);

        var mine = await Consultations().GetAsync(_alice, booking.Id, _ct);
        Assert.Equal(PaymentStatus.Captured, mine.Payment!.Status);

        var ex = await Assert.ThrowsAsync<ConflictException>(() => CheckoutAsync(_alice, booking.Id));
        Assert.Equal("payment.not_payable", ex.Code);
    }

    [Fact]
    public async Task Verify_and_webhooks_for_the_same_payment_call_the_handler_once()
    {
        var (booking, checkout, paid) = await BookAndPayAsync(_alice);
        var attempt = _razorpay.Attempts[checkout.OrderId][0];

        await Payments().VerifyAsync(_alice, new VerifyPaymentRequest(checkout.OrderId, attempt.Id, Sign(checkout.OrderId, attempt.Id)), _ct);
        Assert.True(await WebhookAsync(PaymentEvent("payment.captured", attempt), "evt_1"));
        Assert.True(await WebhookAsync(PaymentEvent("order.paid", attempt), "evt_2"));

        Assert.Equal(1, await AuditCountAsync("consultation.confirm"));
        Assert.Equal(1, await AuditCountAsync("payment.captured"));
        Assert.Equal(1, await AuditCountAsync("payment.fulfilled"));
        Assert.Equal(1, await _db.InvoiceSequences.SumAsync(s => s.LastNumber, _ct));
        Assert.Equal("upi", (await PaymentAsync(checkout.PaymentId)).Method);
        Assert.Equal(BookingStatus.Confirmed, (await BookingAsync(booking.Id)).Status);
        Assert.Equal(PaymentStatus.Captured, paid.Payment.Status);
    }

    // ---------- Webhooks ----------

    [Fact]
    public async Task A_captured_webhook_alone_confirms_the_booking()
    {
        var booking = await BookAsync(_alice, At(8, 10, 40));
        var checkout = await CheckoutAsync(_alice, booking.Id);
        var attempt = _razorpay.AddAttempt(checkout.OrderId, checkout.AmountPaise, "captured");

        Assert.True(await WebhookAsync(PaymentEvent("payment.captured", attempt), "evt_cap"));

        Assert.Equal(BookingStatus.Confirmed, (await BookingAsync(booking.Id)).Status);
        var evt = await _db.WebhookEvents.SingleAsync(_ct);
        Assert.NotNull(evt.ProcessedAt);
        Assert.Equal("payment.captured", evt.EventType);
    }

    [Fact]
    public async Task A_replayed_webhook_is_not_processed_twice()
    {
        var booking = await BookAsync(_alice, At(8, 10, 40));
        var checkout = await CheckoutAsync(_alice, booking.Id);
        var attempt = _razorpay.AddAttempt(checkout.OrderId, checkout.AmountPaise, "captured");
        var body = PaymentEvent("payment.captured", attempt);

        Assert.True(await WebhookAsync(body, "evt_same"));
        Assert.False(await WebhookAsync(body, "evt_same"));
        // Without an event id header the body hash is the key.
        Assert.True(await WebhookAsync(body, string.Empty));
        Assert.False(await WebhookAsync(body, string.Empty));

        Assert.Equal(2, await _db.WebhookEvents.CountAsync(_ct));
        Assert.Equal(1, await AuditCountAsync("consultation.confirm"));
    }

    [Fact]
    public async Task A_webhook_with_a_bad_signature_is_refused_and_not_stored()
    {
        var body = """{"event":"payment.captured","payload":{}}"""u8.ToArray();

        var ex = await Assert.ThrowsAsync<AppException>(() => Payments().ReceiveWebhookAsync(body, RazorpaySignature.Compute(body, "other"), "evt_x", _ct));

        Assert.Equal("payment.invalid_signature", ex.Code);
        Assert.Empty(_db.WebhookEvents);
    }

    [Fact]
    public async Task A_signed_but_unprocessable_webhook_is_stored_with_its_error_and_counted()
    {
        // The body used by the staging alert test in docs/api/monitoring.md.
        long failures = 0;
        using var listener = new MeterListener();
        listener.InstrumentPublished = (instrument, l) =>
        {
            if (instrument.Meter.Name == AppMetrics.MeterName && instrument.Name == "jk.webhook.failures")
            {
                l.EnableMeasurementEvents(instrument);
            }
        };
        listener.SetMeasurementEventCallback<long>((_, value, _, _) => Interlocked.Add(ref failures, value));
        listener.Start();

        var body = """{"event":"payment.captured","payload":{}}"""u8.ToArray();
        await WebhookAsync(body, "evt_unprocessable");

        var stored = await _db.WebhookEvents.AsNoTracking().SingleAsync(_ct);
        Assert.Null(stored.ProcessedAt);
        Assert.NotNull(stored.Error);
        Assert.True(Interlocked.Read(ref failures) >= 1);
    }

    [Fact]
    public async Task A_failed_attempt_is_recorded_and_a_later_capture_still_wins()
    {
        var booking = await BookAsync(_alice, At(8, 10, 40));
        var checkout = await CheckoutAsync(_alice, booking.Id);
        var failed = _razorpay.AddAttempt(checkout.OrderId, checkout.AmountPaise, "failed", "Payment was declined by the bank.");

        await WebhookAsync(PaymentEvent("payment.failed", failed), "evt_f");
        var afterFail = await PaymentAsync(checkout.PaymentId);
        Assert.Equal(PaymentStatus.Failed, afterFail.Status);
        Assert.Equal("Payment was declined by the bank.", afterFail.FailureReason);

        // Retry on the same order succeeds.
        var retry = await CheckoutAsync(_alice, booking.Id);
        Assert.Equal(checkout.OrderId, retry.OrderId);
        var ok = _razorpay.AddAttempt(checkout.OrderId, checkout.AmountPaise, "captured");
        await WebhookAsync(PaymentEvent("payment.captured", ok), "evt_c");
        await WebhookAsync(PaymentEvent("payment.failed", failed), "evt_f_late");

        var paid = await PaymentAsync(checkout.PaymentId);
        Assert.Equal(PaymentStatus.Captured, paid.Status);
        Assert.Equal(ok.Id, paid.RazorpayPaymentId);
        Assert.Null(paid.FailureReason);
    }

    // ---------- Late payments ----------

    [Fact]
    public async Task Payment_after_the_hold_lapsed_confirms_when_the_slot_is_still_free()
    {
        var booking = await BookAsync(_alice, At(8, 10, 40));
        var checkout = await CheckoutAsync(_alice, booking.Id);
        _clock.Advance(TimeSpan.FromMinutes(15));
        await Consultations().ExpireHoldsAsync(_ct);
        Assert.Equal(BookingStatus.Expired, (await BookingAsync(booking.Id)).Status);

        var attempt = _razorpay.AddAttempt(checkout.OrderId, checkout.AmountPaise, "captured");
        await WebhookAsync(PaymentEvent("payment.captured", attempt), "evt_late");

        var stored = await BookingAsync(booking.Id);
        Assert.Equal(BookingStatus.Confirmed, stored.Status);
        Assert.Null(stored.CancelReason);
        Assert.Empty(_razorpay.Refunds);
    }

    [Fact]
    public async Task Payment_after_the_hold_lapsed_is_refunded_when_the_slot_was_taken()
    {
        var booking = await BookAsync(_alice, At(8, 10, 40));
        var checkout = await CheckoutAsync(_alice, booking.Id);
        _clock.Advance(TimeSpan.FromMinutes(15));
        await BookAsync(_bob, At(8, 10, 40));

        var attempt = _razorpay.AddAttempt(checkout.OrderId, checkout.AmountPaise, "captured");
        await WebhookAsync(PaymentEvent("payment.captured", attempt), "evt_late");

        Assert.NotEqual(BookingStatus.Confirmed, (await BookingAsync(booking.Id)).Status);
        var refund = Assert.Single(_razorpay.Refunds);
        Assert.Equal(2100_00, refund.Amount);
        Assert.Equal(attempt.Id, refund.PaymentId);
        var payment = await PaymentAsync(checkout.PaymentId);
        Assert.Equal(PaymentStatus.Refunded, payment.Status);
        Assert.Contains("no longer free", Assert.Single(payment.Refunds).Reason, StringComparison.Ordinal);
    }

    [Fact]
    public async Task Late_payment_policy_refund_always_refunds()
    {
        var settings = await _db.BookingSettings.FirstAsync(_ct);
        settings.LatePaymentPolicy = LatePaymentPolicy.Refund;
        await _db.SaveChangesAsync(_ct);
        var booking = await BookAsync(_alice, At(8, 10, 40));
        var checkout = await CheckoutAsync(_alice, booking.Id);
        _clock.Advance(TimeSpan.FromMinutes(11));

        var attempt = _razorpay.AddAttempt(checkout.OrderId, checkout.AmountPaise, "captured");
        await Payments().VerifyAsync(_alice, new VerifyPaymentRequest(checkout.OrderId, attempt.Id, Sign(checkout.OrderId, attempt.Id)), _ct);

        Assert.Equal(BookingStatus.PendingPayment, (await BookingAsync(booking.Id)).Status);
        Assert.Equal(PaymentStatus.Refunded, (await PaymentAsync(checkout.PaymentId)).Status);
    }

    [Fact]
    public async Task A_hold_cancelled_while_paying_is_refunded()
    {
        var booking = await BookAsync(_alice, At(8, 10, 40));
        var checkout = await CheckoutAsync(_alice, booking.Id);
        await Consultations().CancelAsync(_alice, booking.Id, new CancelBookingRequest(null), _ct);

        var attempt = _razorpay.AddAttempt(checkout.OrderId, checkout.AmountPaise, "captured");
        await WebhookAsync(PaymentEvent("payment.captured", attempt), "evt_c");

        Assert.Equal(BookingStatus.Cancelled, (await BookingAsync(booking.Id)).Status);
        Assert.Single(_razorpay.Refunds);
    }

    // ---------- Cancellation refunds (owner rules, 2026-12-09) ----------

    [Fact]
    public async Task User_cancelling_a_paid_booking_in_time_gets_a_full_refund()
    {
        var (booking, checkout, _) = await BookAndPayAsync(_alice);

        var cancelled = await Consultations().CancelAsync(_alice, booking.Id, new CancelBookingRequest("Travelling"), _ct);

        Assert.Equal(BookingStatus.Cancelled, cancelled.Status);
        Assert.Equal(PaymentStatus.Refunded, cancelled.Payment!.Status);
        Assert.Equal(2100_00, cancelled.Payment.RefundedPaise);
        var refund = Assert.Single(_razorpay.Refunds);
        Assert.Equal(2100_00, refund.Amount);
        var stored = Assert.Single((await PaymentAsync(checkout.PaymentId)).Refunds);
        Assert.Null(stored.InitiatedByAdminId);
        Assert.Equal(RefundStatus.Processed, stored.Status);
        Assert.Equal(1, await AuditCountAsync("payment.refund"));
    }

    [Fact]
    public async Task Admin_cancelling_a_paid_booking_refunds_in_full_at_any_time()
    {
        var (booking, _, _) = await BookAndPayAsync(_alice, At(7, 10, 40)); // inside the 24 h user window
        _clock.Advance(TimeSpan.FromHours(3));

        var detail = await AdminConsultations().CancelAsync(_ownerId, null, booking.Id, new AdminCancelBookingRequest("Astrologer unwell"), _ct);

        Assert.Equal(PaymentStatus.Refunded, detail.Payment!.Status);
        Assert.Equal(2100_00, Assert.Single(_razorpay.Refunds).Amount);
    }

    [Fact]
    public async Task No_show_and_completed_bookings_are_not_refunded()
    {
        var (first, _, _) = await BookAndPayAsync(_alice, At(7, 10, 40));
        var (second, _, _) = await BookAndPayAsync(_bob, At(7, 11, 20));
        _clock.Advance(TimeSpan.FromHours(6));

        await AdminConsultations().NoShowAsync(_ownerId, null, first.Id, _ct);
        await AdminConsultations().CompleteAsync(_ownerId, null, second.Id, _ct);

        Assert.Empty(_razorpay.Refunds);
    }

    // ---------- Owner refunds ----------

    [Fact]
    public async Task Owner_can_refund_in_part_then_the_rest()
    {
        var (_, checkout, _) = await BookAndPayAsync(_alice);

        var partial = await AdminPayments().RefundAsync(_ownerId, checkout.PaymentId, new CreateRefundRequest(500_00, "Late start"), _ct);
        Assert.Equal(PaymentStatus.PartiallyRefunded, partial.Payment.Status);
        Assert.Equal(1600_00, partial.RefundablePaise);

        var tooLarge = await Assert.ThrowsAsync<ConflictException>(() => AdminPayments().RefundAsync(_ownerId, checkout.PaymentId, new CreateRefundRequest(1600_01, "x"), _ct));
        Assert.Equal("payment.refund_too_large", tooLarge.Code);

        var rest = await AdminPayments().RefundAsync(_ownerId, checkout.PaymentId, new CreateRefundRequest(null, "Goodwill"), _ct);
        Assert.Equal(PaymentStatus.Refunded, rest.Payment.Status);
        Assert.Equal(2100_00, rest.Payment.RefundedPaise);
        Assert.Equal(0, rest.RefundablePaise);
        Assert.All(rest.Refunds, r => Assert.Equal(RefundStatus.Processed, r.Status));
        Assert.Equal(2, await AuditCountAsync("payment.refund"));

        var none = await Assert.ThrowsAsync<ConflictException>(() => AdminPayments().RefundAsync(_ownerId, checkout.PaymentId, new CreateRefundRequest(null, "again"), _ct));
        Assert.Equal("payment.nothing_to_refund", none.Code);
    }

    [Fact]
    public async Task Payment_status_changes_only_when_razorpay_reports_the_refund_processed()
    {
        var (_, checkout, _) = await BookAndPayAsync(_alice);
        _razorpay.RefundStatus = "pending";

        var pending = await AdminPayments().RefundAsync(_ownerId, checkout.PaymentId, new CreateRefundRequest(null, "Cancelled by phone"), _ct);
        Assert.Equal(PaymentStatus.Captured, pending.Payment.Status);
        Assert.Equal(RefundStatus.Pending, Assert.Single(pending.Refunds).Status);

        var remote = _razorpay.Refunds[0].Refund with { Status = "processed" };
        await WebhookAsync(RefundEvent("refund.processed", remote), "evt_r1");
        await WebhookAsync(RefundEvent("refund.processed", remote), "evt_r1");

        var payment = await PaymentAsync(checkout.PaymentId);
        Assert.Equal(PaymentStatus.Refunded, payment.Status);
        Assert.Equal(2100_00, payment.RefundedPaise);
        Assert.Equal(RefundStatus.Processed, Assert.Single(payment.Refunds).Status);
    }

    [Fact]
    public async Task A_refund_razorpay_rejects_is_marked_failed_and_can_be_retried()
    {
        var (_, checkout, _) = await BookAndPayAsync(_alice);
        _razorpay.RefundError = new RazorpayException("Your account does not have enough balance to carry out the refund operation.", 400, "BAD_REQUEST_ERROR");

        var ex = await Assert.ThrowsAsync<AppException>(() => AdminPayments().RefundAsync(_ownerId, checkout.PaymentId, new CreateRefundRequest(null, "x"), _ct));
        Assert.Equal("payment.refund_failed", ex.Code);
        var detail = await AdminPayments().GetAsync(checkout.PaymentId, _ct);
        Assert.Equal(RefundStatus.Failed, Assert.Single(detail.Refunds).Status);
        Assert.Equal(2100_00, detail.RefundablePaise);

        _razorpay.RefundError = null;
        var ok = await AdminPayments().RefundAsync(_ownerId, checkout.PaymentId, new CreateRefundRequest(null, "x"), _ct);
        Assert.Equal(PaymentStatus.Refunded, ok.Payment.Status);
    }

    [Fact]
    public async Task An_automatic_refund_razorpay_rejects_stays_pending_and_is_retried_with_the_same_key()
    {
        var (booking, checkout, _) = await BookAndPayAsync(_alice);
        _razorpay.RefundError = new RazorpayException("Razorpay could not be reached.");

        await Consultations().CancelAsync(_alice, booking.Id, new CancelBookingRequest(null), _ct);
        var refund = Assert.Single((await PaymentAsync(checkout.PaymentId)).Refunds);
        Assert.Equal(RefundStatus.Pending, refund.Status);
        Assert.NotNull(refund.Error);

        _razorpay.RefundError = null;
        _clock.Advance(TimeSpan.FromMinutes(15));
        await Payments().ReconcileAsync(_ct);

        var payment = await PaymentAsync(checkout.PaymentId);
        Assert.Equal(PaymentStatus.Refunded, payment.Status);
        Assert.Equal(refund.Id.ToString("N"), Assert.Single(_razorpay.Refunds).IdempotencyKey);
    }

    [Fact]
    public async Task A_refund_made_on_the_razorpay_dashboard_is_recorded()
    {
        var (_, checkout, paid) = await BookAndPayAsync(_alice);
        var payment = await PaymentAsync(checkout.PaymentId);

        await WebhookAsync(RefundEvent("refund.processed", new RazorpayRefund("rfnd_dash", payment.RazorpayPaymentId!, 300_00, "processed", null)), "evt_d");

        var after = await PaymentAsync(checkout.PaymentId);
        Assert.Equal(PaymentStatus.PartiallyRefunded, after.Status);
        Assert.Equal(RefundService.DashboardReason, Assert.Single(after.Refunds).Reason);
        Assert.Equal(PaymentStatus.Captured, paid.Payment.Status);
    }

    // ---------- Reconciliation ----------

    [Fact]
    public async Task Reconciliation_settles_payments_older_than_ten_minutes()
    {
        var booking = await BookAsync(_alice, At(8, 10, 40));
        var checkout = await CheckoutAsync(_alice, booking.Id);
        _razorpay.AddAttempt(checkout.OrderId, checkout.AmountPaise, "captured");

        _clock.Advance(TimeSpan.FromMinutes(5));
        var early = await Payments().ReconcileAsync(_ct);
        Assert.Equal(0, early.Checked);

        _clock.Advance(TimeSpan.FromMinutes(6));
        var result = await Payments().ReconcileAsync(_ct);

        Assert.Equal(1, result.Checked);
        Assert.Equal(1, result.Settled);
        Assert.Equal(PaymentStatus.Captured, (await PaymentAsync(checkout.PaymentId)).Status);
        // The hold lapsed at 10 min but the slot is free, so the booking is confirmed (default policy).
        Assert.Equal(BookingStatus.Confirmed, (await BookingAsync(booking.Id)).Status);
    }

    [Fact]
    public async Task Check_settles_a_payment_after_the_app_was_closed()
    {
        var booking = await BookAsync(_alice, At(8, 10, 40));
        var checkout = await CheckoutAsync(_alice, booking.Id);
        _razorpay.AddAttempt(checkout.OrderId, checkout.AmountPaise, "captured");

        var checkedPayment = await Payments().CheckAsync(_alice, checkout.PaymentId, _ct);

        Assert.Equal(PaymentStatus.Captured, checkedPayment.Payment.Status);
        Assert.Equal(BookingStatus.Confirmed, (await BookingAsync(booking.Id)).Status);
        await Assert.ThrowsAsync<NotFoundException>(() => Payments().CheckAsync(_bob, checkout.PaymentId, _ct));
    }

    [Fact]
    public async Task Reconciliation_retries_a_failed_webhook()
    {
        var booking = await BookAsync(_alice, At(8, 10, 40));
        var checkout = await CheckoutAsync(_alice, booking.Id);
        var attempt = _razorpay.AddAttempt(checkout.OrderId, checkout.AmountPaise, "captured");
        var body = PaymentEvent("payment.captured", attempt);
        var evt = new WebhookEvent { Provider = PaymentService.Provider, EventId = "evt_stuck", EventType = "payment.captured", PayloadJson = Encoding.UTF8.GetString(body), ReceivedAt = _clock.GetUtcNow(), Attempts = 1, Error = "timeout" };
        _db.WebhookEvents.Add(evt);
        await _db.SaveChangesAsync(_ct);
        _options.KeyId = string.Empty;
        _options.KeySecret = string.Empty; // only the webhook path settles it

        _clock.Advance(TimeSpan.FromMinutes(2));
        var result = await Payments().ReconcileAsync(_ct);

        Assert.Equal(1, result.WebhooksProcessed);
        Assert.Equal(BookingStatus.Confirmed, (await BookingAsync(booking.Id)).Status);
    }

    // ---------- History and admin ----------

    [Fact]
    public async Task History_and_admin_list_show_paid_payments_and_daily_totals()
    {
        var (_, checkout, _) = await BookAndPayAsync(_alice);
        await AdminPayments().RefundAsync(_ownerId, checkout.PaymentId, new CreateRefundRequest(100_00, "x"), _ct);
        var abandoned = await BookAsync(_bob, At(8, 11, 20));
        await CheckoutAsync(_bob, abandoned.Id);

        var mine = await Payments().ListMineAsync(_alice, new MyPaymentsQuery(), _ct);
        Assert.Equal(PaymentStatus.PartiallyRefunded, Assert.Single(mine.Items).Status);
        Assert.Empty((await Payments().ListMineAsync(_bob, new MyPaymentsQuery(), _ct)).Items);

        var list = await AdminPayments().ListAsync(new AdminPaymentsQuery(), _ct);
        var item = Assert.Single(list.Items);
        Assert.Equal("Alice", item.UserName);
        Assert.NotNull(item.PurposeReference);
        Assert.Single((await AdminPayments().ListAsync(new AdminPaymentsQuery { Status = PaymentStatus.Created }, _ct)).Items);
        Assert.Single((await AdminPayments().ListAsync(new AdminPaymentsQuery { Search = "Alice", From = new DateOnly(2026, 12, 7) }, _ct)).Items);

        var summary = await AdminPayments().SummaryAsync(new PaymentSummaryQuery(), _ct);
        Assert.Equal(new PaymentTotalsDto(2100_00, 100_00, 2000_00, 1), summary.Today);
        Assert.Equal(summary.Today, summary.ThisMonth);
        Assert.Equal(30, summary.Days.Count);
        Assert.Equal(new DateOnly(2026, 12, 7), summary.Days[^1].Date);
    }

    [Theory]
    [InlineData("2026-12-09T10:00:00+05:30", "2026-27")]
    [InlineData("2027-03-31T23:59:00+05:30", "2026-27")]
    [InlineData("2027-03-31T19:00:00+00:00", "2027-28")] // 00:30 IST on 1 April
    [InlineData("2026-04-01T00:00:00+05:30", "2026-27")]
    public void Receipts_number_by_indian_financial_year(string instant, string expected) =>
        Assert.Equal(expected, SqlInvoiceNumbers.FinancialYear(DateTimeOffset.Parse(instant, System.Globalization.CultureInfo.InvariantCulture), TimeZoneInfo.FindSystemTimeZoneById("Asia/Kolkata")));
}
