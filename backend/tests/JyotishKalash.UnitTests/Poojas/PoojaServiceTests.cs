using System.Text;
using JyotishKalash.Application.Astrology;
using JyotishKalash.Application.Common;
using JyotishKalash.Application.Consultations;
using JyotishKalash.Application.Notifications;
using JyotishKalash.Application.Payments;
using JyotishKalash.Application.Poojas;
using JyotishKalash.Domain.Astrologers;
using JyotishKalash.Domain.Notifications;
using JyotishKalash.Domain.Payments;
using JyotishKalash.Domain.Poojas;
using JyotishKalash.Domain.Users;
using JyotishKalash.Infrastructure.Payments;
using JyotishKalash.Infrastructure.Persistence;
using JyotishKalash.UnitTests.Notifications;
using JyotishKalash.UnitTests.Payments;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Microsoft.Extensions.Time.Testing;

namespace JyotishKalash.UnitTests.Poojas;

/// <summary>Pooja booking flows through the real payment, refund and capture code, with a fake Razorpay.</summary>
public sealed class PoojaServiceTests
{
    private const string KeySecret = "EnLs21M47BllR3X8PSFtjtbd";
    private static readonly TimeSpan Ist = TimeSpan.FromMinutes(330);

    // Tuesday 2026-12-15 10:00 IST.
    private static readonly DateTimeOffset Start = new(2026, 12, 15, 10, 0, 0, Ist);

    private readonly CancellationToken _ct = TestContext.Current.CancellationToken;
    private readonly FakeTimeProvider _clock = new(Start);
    private readonly FakeRazorpay _razorpay = new();
    private readonly RecordingEvents _events = new();
    private readonly AppDbContext _db;
    private readonly Guid _alice;
    private readonly Guid _bob;
    private readonly Guid _adminId = Guid.NewGuid();
    private readonly Pooja _pooja;
    private readonly PaymentOptions _options = new() { KeyId = "rzp_test_abc", KeySecret = KeySecret, WebhookSecret = "whsec" };

    private static readonly PoojaParticipant Rahul = new("Rahul Sharma", new DateOnly(1990, 4, 12), "06:45", "Kanpur", "Suresh Sharma", "Ramesh Sharma", "Bharadwaj");

    public PoojaServiceTests()
    {
        _db = TestDb.Create(_clock);
        var astrologer = new Astrologer { DisplayNameEn = "Pt. Sharma", DisplayNameHi = "पं. शर्मा", Languages = ["hi"] };
        _db.Astrologers.Add(astrologer);
        _alice = AddUser("+919800000001", "Alice");
        _bob = AddUser("+919800000002", "Bob");
        _pooja = new Pooja { AstrologerId = astrologer.Id, NameEn = "Rudrabhishek", NameHi = "रुद्राभिषेक", PricePaise = 5100_00, CancellationFeePercent = 20 };
        _pooja.Places.Add(new PoojaPlace { PoojaId = _pooja.Id, NameEn = "Varanasi", NameHi = "वाराणसी", SortOrder = 0 });
        _pooja.Places.Add(new PoojaPlace { PoojaId = _pooja.Id, NameEn = "Ujjain", NameHi = "उज्जैन", PricePaise = 7100_00, SortOrder = 1 });
        _db.Poojas.Add(_pooja);
        _db.SaveChanges();
    }

    private Guid Varanasi => _pooja.Places[0].Id;

    private Guid Ujjain => _pooja.Places[1].Id;

    private Guid AddUser(string phone, string name)
    {
        var user = new User { PhoneNumber = phone, FirebaseUid = "uid" + phone, Name = name };
        _db.Users.Add(user);
        return user.Id;
    }

    // ---------- Wiring ----------

    private ConsultationScheduler Scheduler() => new(_db, _clock, Options.Create(new AstrologyOptions()));

    private AuditLogger Audit() => new(_db, _clock);

    private RefundService Refunds() => new(_db, _razorpay, Audit(), _clock, NullLogger<RefundService>.Instance, _events);

    private PaymentService Payments() => new(
        _db, _razorpay,
        [new PoojaBookingPaymentHandler(_db, Audit(), _events, _clock)],
        Refunds(),
        new SqlInvoiceNumbers(_db, Options.Create(_options), Options.Create(new AstrologyOptions())),
        Audit(), Options.Create(_options), Options.Create(new AstrologyOptions()), _clock, NullLogger<PaymentService>.Instance, _events);

    private PoojaService Poojas() => new(_db, Scheduler(), Payments(), Refunds(), Audit(), _events, Options.Create(new PoojaOptions()), _clock);

    private AdminPoojaService Admin() => new(_db, Scheduler(), Poojas(), Audit(), _events, Options.Create(new PoojaOptions()), _clock);

    // ---------- Helpers ----------

    private async Task SetAdvanceAsync(int percent)
    {
        var pooja = await _db.Poojas.FirstAsync(p => p.Id == _pooja.Id, _ct);
        pooja.AdvanceEnabled = true;
        pooja.AdvancePercent = percent;
        await _db.SaveChangesAsync(_ct);
    }

    private Task<PoojaBookingDto> BookAsync(Guid user, bool payAdvance = false, Guid? place = null, int participants = 1) =>
        Poojas().CreateAsync(user, new CreatePoojaBookingRequest(_pooja.Id, place ?? Varanasi, Enumerable.Repeat(Rahul, participants).ToList(), "Good health", null, payAdvance), _ct);

    /// <summary>Pays what is due now through checkout + verify, like the app does.</summary>
    private async Task<CheckoutDto> PayAsync(Guid user, Guid bookingId)
    {
        var checkout = await Poojas().PayAsync(user, bookingId, _ct);
        var attempt = _razorpay.AddAttempt(checkout.OrderId, checkout.AmountPaise, "captured");
        var sign = RazorpaySignature.Compute(Encoding.UTF8.GetBytes($"{checkout.OrderId}|{attempt.Id}"), KeySecret);
        await Payments().VerifyAsync(user, new VerifyPaymentRequest(checkout.OrderId, attempt.Id, sign), _ct);
        return checkout;
    }

    private async Task<PoojaBooking> ReadAsync(Guid id)
    {
        _db.ClearChangeTracker();
        return await _db.PoojaBookings.AsNoTracking().FirstAsync(b => b.Id == id, _ct);
    }

    // ---------- Tests ----------

    [Fact]
    public async Task Booking_prices_on_the_server_from_the_place()
    {
        var varanasi = await BookAsync(_alice);
        var ujjain = await BookAsync(_alice, place: Ujjain);

        Assert.Equal(PoojaBookingStatus.PendingPayment, varanasi.Status);
        Assert.Equal(5100_00, varanasi.PricePaise);
        Assert.Equal(5100_00, varanasi.NextPaymentPaise);
        Assert.Equal(7100_00, ujjain.PricePaise);
        Assert.Equal("Ujjain", ujjain.PlaceNameEn);
        Assert.Single(varanasi.Participants);
    }

    [Fact]
    public async Task Advance_is_refused_unless_the_admin_turned_it_on()
    {
        var refused = await Assert.ThrowsAsync<AppException>(() => BookAsync(_alice, payAdvance: true));
        Assert.Equal("pooja.advance_unavailable", refused.Code);

        await SetAdvanceAsync(50);
        var booking = await BookAsync(_alice, payAdvance: true);
        Assert.Equal(2550_00, booking.AdvancePaise);
        Assert.Equal(2550_00, booking.NextPaymentPaise);
    }

    [Fact]
    public async Task Too_many_participants_and_unknown_places_are_refused()
    {
        var tooMany = await Assert.ThrowsAsync<AppException>(() => BookAsync(_alice, participants: 6));
        Assert.Equal("pooja.too_many_participants", tooMany.Code);
        var place = await Assert.ThrowsAsync<AppException>(() => BookAsync(_alice, place: Guid.NewGuid()));
        Assert.Equal("pooja.place_unknown", place.Code);
    }

    [Fact]
    public async Task Advance_then_balance_makes_it_fully_paid_with_two_payments()
    {
        await SetAdvanceAsync(50);
        var booking = await BookAsync(_alice, payAdvance: true);

        var first = await PayAsync(_alice, booking.Id);
        Assert.Equal(2550_00, first.AmountPaise);
        var afterAdvance = await Poojas().GetMineAsync(_alice, booking.Id, _ct);
        Assert.Equal(PoojaBookingStatus.AdvancePaid, afterAdvance.Status);
        Assert.Equal(2550_00, afterAdvance.PaidPaise);
        Assert.Equal(2550_00, afterAdvance.BalancePaise);
        Assert.True(afterAdvance.CanPay);

        var balance = await PayAsync(_alice, booking.Id);
        Assert.Equal(2550_00, balance.AmountPaise);
        Assert.Contains("balance", balance.Description, StringComparison.Ordinal);

        var paid = await Poojas().GetMineAsync(_alice, booking.Id, _ct);
        Assert.Equal(PoojaBookingStatus.FullyPaid, paid.Status);
        Assert.Equal(5100_00, paid.PaidPaise);
        Assert.Equal(0, paid.BalancePaise);
        Assert.False(paid.CanPay);
        Assert.Equal(2, paid.Payments.Count);
        Assert.Equal(5100_00, paid.Payments.Sum(p => p.AmountPaise));
        Assert.Contains($"pooja-booked:{booking.Id}", _events.Calls);
        Assert.Contains($"pooja-paid:{booking.Id}", _events.Calls);

        // Nothing more can be paid.
        var nothing = await Assert.ThrowsAsync<ConflictException>(() => Poojas().PayAsync(_alice, booking.Id, _ct));
        Assert.Equal("payment.not_payable", nothing.Code);
        Assert.Empty(_razorpay.Refunds);
    }

    [Fact]
    public async Task A_retried_capture_is_applied_once()
    {
        var booking = await BookAsync(_alice);
        var checkout = await PayAsync(_alice, booking.Id);
        var payment = await _db.Payments.AsNoTracking().FirstAsync(p => p.Id == checkout.PaymentId, _ct);

        var handler = new PoojaBookingPaymentHandler(_db, Audit(), _events, _clock);
        Assert.True((await handler.OnCapturedAsync(payment, _ct)).Fulfilled);
        Assert.True((await handler.OnCapturedAsync(payment, _ct)).Fulfilled);

        var stored = await ReadAsync(booking.Id);
        Assert.Equal(5100_00, stored.PaidPaise);
        Assert.Equal(1, await _db.PoojaBookingPayments.CountAsync(l => l.BookingId == booking.Id, _ct));
    }

    [Fact]
    public async Task A_second_full_payment_from_another_phone_is_refunded()
    {
        var booking = await BookAsync(_alice);
        await PayAsync(_alice, booking.Id);

        // A stale checkout paid after the booking was already paid in full.
        var stale = new Payment
        {
            UserId = _alice, PurposeType = PaymentPurposeType.Pooja, PurposeId = booking.Id, AmountPaise = 5100_00, Description = "stale",
            RazorpayOrderId = "order_stale", RazorpayPaymentId = "pay_stale", Status = PaymentStatus.Captured, CapturedAt = _clock.GetUtcNow(),
        };
        var outcome = await new PoojaBookingPaymentHandler(_db, Audit(), _events, _clock).OnCapturedAsync(stale, _ct);

        Assert.False(outcome.Fulfilled);
        Assert.Equal(5100_00, (await ReadAsync(booking.Id)).PaidPaise);
    }

    [Fact]
    public async Task User_cancel_keeps_the_fee_and_refunds_the_rest_across_payments()
    {
        await SetAdvanceAsync(50);
        var booking = await BookAsync(_alice, payAdvance: true);
        await PayAsync(_alice, booking.Id);
        await PayAsync(_alice, booking.Id);

        var cancelled = await Poojas().CancelAsync(_alice, booking.Id, new CancelPoojaBookingRequest(), _ct);

        Assert.Equal(PoojaBookingStatus.Refunded, cancelled.Status);
        Assert.Equal(1020_00, cancelled.CancellationFeePaise); // 20% of ₹5,100
        Assert.Equal(4080_00, _razorpay.Refunds.Sum(r => r.Amount));
        Assert.Equal(2, _razorpay.Refunds.Count); // the newest payment in full, then the rest from the advance
        Assert.Contains($"pooja-cancelled:{booking.Id}", _events.Calls);
    }

    [Fact]
    public async Task User_cannot_cancel_on_the_pooja_day()
    {
        var booking = await BookAsync(_alice);
        await PayAsync(_alice, booking.Id);
        await Admin().ScheduleAsync(_adminId, null, booking.Id, new SchedulePoojaRequest(new DateOnly(2026, 12, 18), "6:15 am"), _ct);

        // 17 Dec: the day before — allowed. Check the flag, then move to the pooja day.
        _clock.SetUtcNow(new DateTimeOffset(2026, 12, 17, 23, 0, 0, Ist));
        Assert.True((await Poojas().GetMineAsync(_alice, booking.Id, _ct)).CanCancel);

        _clock.SetUtcNow(new DateTimeOffset(2026, 12, 18, 0, 5, 0, Ist));
        var closed = await Assert.ThrowsAsync<ConflictException>(() => Poojas().CancelAsync(_alice, booking.Id, new CancelPoojaBookingRequest(), _ct));
        Assert.Equal("pooja.cancel_window_closed", closed.Code);
    }

    [Fact]
    public async Task Admin_cancel_refunds_everything_unless_told_to_keep_the_fee()
    {
        var full = await BookAsync(_alice);
        await PayAsync(_alice, full.Id);
        await Admin().CancelAsync(_adminId, null, full.Id, new AdminCancelPoojaRequest("Temple closed"), _ct);
        Assert.Equal(5100_00, _razorpay.Refunds.Sum(r => r.Amount));

        var withFee = await BookAsync(_alice);
        await PayAsync(_alice, withFee.Id);
        var cancelled = await Admin().CancelAsync(_adminId, null, withFee.Id, new AdminCancelPoojaRequest("User asked by phone", DeductFee: true), _ct);
        Assert.Equal(1020_00, cancelled.Booking.CancellationFeePaise);
        Assert.Equal(5100_00 + 4080_00, _razorpay.Refunds.Sum(r => r.Amount));
        Assert.True(await _db.AuditLogs.AnyAsync(a => a.Action == "pooja_booking.cancel" && a.EntityId == withFee.Id.ToString(), _ct));
    }

    [Fact]
    public async Task Date_must_be_two_days_after_booking_and_scheduling_notifies()
    {
        var booking = await BookAsync(_alice);
        await PayAsync(_alice, booking.Id);

        var early = await Assert.ThrowsAsync<AppException>(() =>
            Admin().ScheduleAsync(_adminId, null, booking.Id, new SchedulePoojaRequest(new DateOnly(2026, 12, 16)), _ct));
        Assert.Equal("pooja.date_too_early", early.Code);

        var scheduled = await Admin().ScheduleAsync(_adminId, null, booking.Id, new SchedulePoojaRequest(new DateOnly(2026, 12, 17), "6:15–7:30 am"), _ct);
        Assert.Equal(PoojaBookingStatus.Scheduled, scheduled.Booking.Status);
        Assert.Equal("6:15–7:30 am", scheduled.Booking.MuhuratText);
        Assert.Contains($"pooja-scheduled:{booking.Id}", _events.Calls);
    }

    [Fact]
    public async Task Unpaid_bookings_cannot_be_scheduled()
    {
        var booking = await BookAsync(_alice);
        var refused = await Assert.ThrowsAsync<ConflictException>(() =>
            Admin().ScheduleAsync(_adminId, null, booking.Id, new SchedulePoojaRequest(new DateOnly(2026, 12, 20)), _ct));
        Assert.Equal("pooja.not_schedulable", refused.Code);
    }

    [Fact]
    public async Task Cannot_complete_with_a_balance_due_unless_overridden_with_an_audited_reason()
    {
        await SetAdvanceAsync(50);
        var booking = await BookAsync(_alice, payAdvance: true);
        await PayAsync(_alice, booking.Id);
        await Admin().ScheduleAsync(_adminId, null, booking.Id, new SchedulePoojaRequest(new DateOnly(2026, 12, 17)), _ct);

        var tooSoon = await Assert.ThrowsAsync<ConflictException>(() => Admin().CompleteAsync(_adminId, null, booking.Id, new CompletePoojaRequest(), _ct));
        Assert.Equal("pooja.not_yet", tooSoon.Code);

        _clock.SetUtcNow(new DateTimeOffset(2026, 12, 17, 12, 0, 0, Ist));
        var due = await Assert.ThrowsAsync<ConflictException>(() => Admin().CompleteAsync(_adminId, null, booking.Id, new CompletePoojaRequest(), _ct));
        Assert.Equal("pooja.balance_due", due.Code);

        var done = await Admin().CompleteAsync(_adminId, null, booking.Id, new CompletePoojaRequest("Paid in cash at the temple"), _ct);
        Assert.Equal(PoojaBookingStatus.Completed, done.Booking.Status);
        Assert.Equal("Paid in cash at the temple", done.CompletionOverrideReason);
        Assert.True(await _db.AuditLogs.AnyAsync(a => a.Action == "pooja_booking.complete_override" && a.EntityId == booking.Id.ToString(), _ct));
        Assert.Contains($"pooja-completed:{booking.Id}", _events.Calls);
    }

    [Fact]
    public async Task Certificate_only_for_the_owner_and_only_once_completed()
    {
        var booking = await BookAsync(_alice);
        await PayAsync(_alice, booking.Id);

        var early = await Assert.ThrowsAsync<ConflictException>(() => Poojas().GetCertificateHtmlAsync(_alice, booking.Id, _ct));
        Assert.Equal("pooja.certificate_unavailable", early.Code);

        await Admin().ScheduleAsync(_adminId, null, booking.Id, new SchedulePoojaRequest(new DateOnly(2026, 12, 17)), _ct);
        _clock.SetUtcNow(new DateTimeOffset(2026, 12, 17, 12, 0, 0, Ist));
        await Admin().CompleteAsync(_adminId, null, booking.Id, new CompletePoojaRequest(), _ct);

        var html = await Poojas().GetCertificateHtmlAsync(_alice, booking.Id, _ct);
        Assert.Contains("Rudrabhishek", html, StringComparison.Ordinal);
        Assert.Contains("रुद्राभिषेक", html, StringComparison.Ordinal);
        Assert.Contains("Rahul Sharma", html, StringComparison.Ordinal);
        Assert.Contains("Bharadwaj", html, StringComparison.Ordinal);
        Assert.Contains("17 December 2026", html, StringComparison.Ordinal);

        await Assert.ThrowsAsync<NotFoundException>(() => Poojas().GetCertificateHtmlAsync(_bob, booking.Id, _ct));
    }

    [Fact]
    public async Task Rebook_copies_participants_and_sankalp_at_todays_price()
    {
        var booking = await BookAsync(_alice, participants: 2);
        await PayAsync(_alice, booking.Id);

        var pooja = await _db.Poojas.FirstAsync(p => p.Id == _pooja.Id, _ct);
        pooja.PricePaise = 5500_00;
        await _db.SaveChangesAsync(_ct);

        var again = await Poojas().RebookAsync(_alice, booking.Id, new RebookPoojaRequest(), _ct);

        Assert.NotEqual(booking.Id, again.Id);
        Assert.Equal(PoojaBookingStatus.PendingPayment, again.Status);
        Assert.Equal(booking.Participants, again.Participants);
        Assert.Equal("Good health", again.SankalpText);
        Assert.Equal(Varanasi, again.PlaceId);
        Assert.Equal(5500_00, again.PricePaise);
        Assert.Equal(booking.Id, (await ReadAsync(again.Id)).RebookedFromId);

        await Assert.ThrowsAsync<NotFoundException>(() => Poojas().RebookAsync(_bob, booking.Id, new RebookPoojaRequest(), _ct));
    }

    [Fact]
    public async Task Unpaid_bookings_expire_after_a_day()
    {
        var booking = await BookAsync(_alice);
        _clock.Advance(TimeSpan.FromHours(25));

        Assert.Equal(1, await Poojas().ExpireAsync(_ct));
        Assert.Equal(PoojaBookingStatus.Expired, (await ReadAsync(booking.Id)).Status);
        Assert.Equal(0, (await Poojas().ListMineAsync(_alice, new PageRequest(), _ct)).TotalCount);
    }

    [Fact]
    public async Task Balance_reminder_goes_once_from_two_days_before_after_nine()
    {
        await SetAdvanceAsync(50);
        var booking = await BookAsync(_alice, payAdvance: true);
        await PayAsync(_alice, booking.Id);
        await Admin().ScheduleAsync(_adminId, null, booking.Id, new SchedulePoojaRequest(new DateOnly(2026, 12, 21)), _ct);
        var sender = new RecordingNotifications();
        var reminders = new ReminderService(_db, sender, Scheduler(), Options.Create(new PoojaOptions()));

        _clock.SetUtcNow(new DateTimeOffset(2026, 12, 18, 12, 0, 0, Ist));
        Assert.Equal(0, await reminders.SendPoojaBalanceRemindersAsync(_ct));

        _clock.SetUtcNow(new DateTimeOffset(2026, 12, 19, 7, 0, 0, Ist));
        Assert.Equal(0, await reminders.SendPoojaBalanceRemindersAsync(_ct)); // before 9 am

        _clock.SetUtcNow(new DateTimeOffset(2026, 12, 19, 9, 30, 0, Ist));
        Assert.Equal(1, await reminders.SendPoojaBalanceRemindersAsync(_ct));
        Assert.Equal(0, await reminders.SendPoojaBalanceRemindersAsync(_ct));
        Assert.Single(sender.Sent, r => r.Template.Type == NotificationType.PoojaBalanceDue && r.Template.Content.BodyEn.Contains("₹2,550", StringComparison.Ordinal));
    }
}

/// <summary>Stores each (user, dedupe key) once, like the unique index, and records what was sent.</summary>
internal sealed class RecordingNotifications : INotificationService
{
    private readonly HashSet<(Guid, string?)> _keys = [];

    public List<NotifyRequest> Sent { get; } = [];

    public Task<NotifyOutcome> NotifyAsync(NotifyRequest request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);
        if (request.DedupeKey is not null && !_keys.Add((request.UserId, request.DedupeKey)))
        {
            return Task.FromResult(new NotifyOutcome(false, 0, NotifySkipReason.Duplicate));
        }

        Sent.Add(request);
        return Task.FromResult(new NotifyOutcome(true, 0, NotifySkipReason.None));
    }

    public Task<BulkNotifyOutcome> NotifyManyAsync(IReadOnlyCollection<Guid> userIds, NotifyTemplate content, CancellationToken cancellationToken) =>
        throw new NotSupportedException();
}
