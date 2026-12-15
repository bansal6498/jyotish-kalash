using JyotishKalash.UnitTests.Notifications;
using JyotishKalash.Application.Astrology;
using JyotishKalash.Application.Common;
using JyotishKalash.Application.Consultations;
using JyotishKalash.Application.Payments;
using JyotishKalash.UnitTests.Payments;
using JyotishKalash.Domain.Astrologers;
using JyotishKalash.Domain.Common;
using JyotishKalash.Domain.Consultations;
using JyotishKalash.Domain.Users;
using JyotishKalash.Infrastructure.Consultations;
using JyotishKalash.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Microsoft.Extensions.Time.Testing;

namespace JyotishKalash.UnitTests.Consultations;

public sealed class ConsultationServiceTests
{
    private static readonly TimeSpan Ist = TimeSpan.FromMinutes(330);

    // Monday 2026-12-07 06:00 IST.
    private static readonly DateTimeOffset Start = new(2026, 12, 7, 6, 0, 0, Ist);

    private readonly CancellationToken _ct = TestContext.Current.CancellationToken;
    private readonly FakeTimeProvider _clock = new(Start);
    private readonly AppDbContext _db;
    private readonly Guid _astrologerId;
    private readonly Guid _typeId;
    private readonly Guid _alice;
    private readonly Guid _bob;
    private readonly Guid _adminId = Guid.NewGuid();

    public ConsultationServiceTests()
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
        var type = new ConsultationType
        {
            AstrologerId = _astrologerId,
            NameEn = "Video",
            NameHi = "वीडियो",
            DurationMinutes = 30,
            Mode = ConsultationMode.Video,
            PricePaise = 2100_00,
        };
        _db.ConsultationTypes.Add(type);
        _typeId = type.Id;
        _alice = AddUser("+919800000001");
        _bob = AddUser("+919800000002");
        _db.SaveChanges();
    }

    private Guid AddUser(string phone)
    {
        var user = new User { PhoneNumber = phone, FirebaseUid = "uid" + phone };
        _db.Users.Add(user);
        return user.Id;
    }

    private readonly RecordingEvents Events = new();

    private ConsultationScheduler Scheduler() => new(_db, _clock, Options.Create(new AstrologyOptions()));

    private RefundService Refunds() => new(_db, new FakeRazorpay(), new AuditLogger(_db, _clock), _clock, NullLogger<RefundService>.Instance, Events);

    private ConsultationService Service() =>
        new(_db, Scheduler(), new SqlScheduleLock(_db), new AuditLogger(_db, _clock), Refunds(), Events);

    private AdminConsultationService Admin() => new(_db, Scheduler(), new AuditLogger(_db, _clock), Refunds(), Events);

    private static DateTimeOffset At(int day, int hour, int minute = 0) => new(2026, 12, day, hour, minute, 0, Ist);

    private Task<MyBookingDto> BookAsync(Guid user, DateTimeOffset start, Guid? profile = null) =>
        Service().CreateAsync(user, new CreateBookingRequest(_typeId, start, profile, "Career?"), _ct);

    private async Task<MyBookingDto> BookConfirmedAsync(Guid user, DateTimeOffset start)
    {
        var booking = await BookAsync(user, start);
        var row = await _db.ConsultationBookings.FirstAsync(b => b.Id == booking.Id, _ct);
        row.Status = BookingStatus.Confirmed;
        row.HoldExpiresAt = null;
        row.ConfirmedAt = _clock.GetUtcNow();
        await _db.SaveChangesAsync(_ct);
        return await Service().GetAsync(user, booking.Id, _ct);
    }

    private async Task<List<string>> FreeTimesAsync(int day)
    {
        var days = await Service().GetSlotsAsync(new SlotsQuery { TypeId = _typeId, From = new DateOnly(2026, 12, day), To = new DateOnly(2026, 12, day) }, _ct);
        return days.Single().Slots.Select(s => s.StartAt.ToString("HH:mm", System.Globalization.CultureInfo.InvariantCulture)).ToList();
    }

    [Fact]
    public async Task Catalog_lists_active_types_with_rules()
    {
        _db.ConsultationTypes.Add(new ConsultationType { AstrologerId = _astrologerId, NameEn = "Off", NameHi = "बंद", DurationMinutes = 15, PricePaise = 100, IsActive = false });
        await _db.SaveChangesAsync(_ct);

        var catalog = await Service().GetCatalogAsync(_ct);

        Assert.Equal("Pt. Sharma", catalog.Astrologer!.DisplayNameEn);
        var type = Assert.Single(catalog.Types);
        Assert.Equal(2100_00, type.PricePaise);
        Assert.Equal(new BookingRulesDto(2, 14, 10, 24, 12, 1), catalog.Rules);
    }

    [Fact]
    public async Task Booking_holds_the_slot_at_the_server_price()
    {
        var booking = await BookAsync(_alice, At(8, 10, 40));

        Assert.Equal(BookingStatus.PendingPayment, booking.Status);
        Assert.Equal(2100_00, booking.PricePaise);
        Assert.Equal(ConsultationMode.Video, booking.Mode);
        Assert.Equal(At(8, 11, 10), booking.EndAt);
        Assert.Equal(Start.AddMinutes(10), booking.HoldExpiresAt);
        Assert.StartsWith("C-", booking.BookingNumber, StringComparison.Ordinal);
        Assert.True(booking.CanCancel);
        Assert.False(booking.CanReschedule);
        Assert.DoesNotContain("10:40", await FreeTimesAsync(8));
    }

    [Fact]
    public async Task Taken_slot_cannot_be_booked_again()
    {
        await BookAsync(_alice, At(8, 10, 40));

        var ex = await Assert.ThrowsAsync<ConflictException>(() => BookAsync(_bob, At(8, 10, 40)));

        Assert.Equal("consultation.slot_unavailable", ex.Code);
    }

    [Fact]
    public async Task Off_grid_or_too_soon_starts_are_refused()
    {
        var offGrid = await Assert.ThrowsAsync<ConflictException>(() => BookAsync(_alice, At(8, 10, 30)));
        var tooSoon = await Assert.ThrowsAsync<ConflictException>(() => BookAsync(_alice, At(7, 6, 0).AddHours(1)));
        var tooFar = await Assert.ThrowsAsync<ConflictException>(() => BookAsync(_alice, At(22, 10, 0)));

        Assert.All([offGrid, tooSoon, tooFar], e => Assert.Equal("consultation.slot_unavailable", e.Code));
    }

    [Fact]
    public async Task Unpaid_hold_frees_the_slot_after_the_hold_time()
    {
        var held = await BookAsync(_alice, At(8, 10, 40));

        _clock.Advance(TimeSpan.FromMinutes(9));
        Assert.DoesNotContain("10:40", await FreeTimesAsync(8));

        _clock.Advance(TimeSpan.FromMinutes(1));
        Assert.Contains("10:40", await FreeTimesAsync(8));
        var bobs = await BookAsync(_bob, At(8, 10, 40));
        Assert.Equal(BookingStatus.PendingPayment, bobs.Status);

        var alices = await Service().GetAsync(_alice, held.Id, _ct);
        Assert.Equal(BookingStatus.Expired, alices.Status);
        Assert.False(alices.CanCancel);
    }

    [Fact]
    public async Task Expiry_job_marks_lapsed_holds_expired()
    {
        var held = await BookAsync(_alice, At(8, 10, 40));
        _clock.Advance(TimeSpan.FromMinutes(11));

        var expired = await Service().ExpireHoldsAsync(_ct);

        Assert.Equal(1, expired);
        var stored = await _db.ConsultationBookings.AsNoTracking().SingleAsync(b => b.Id == held.Id, _ct);
        Assert.Equal(BookingStatus.Expired, stored.Status);
        Assert.Equal("system", stored.CancelledBy);
        Assert.Equal(0, await Service().ExpireHoldsAsync(_ct));
    }

    [Fact]
    public async Task New_booking_releases_my_earlier_hold_even_for_the_same_slot()
    {
        var first = await BookAsync(_alice, At(8, 10, 40));

        var again = await BookAsync(_alice, At(8, 10, 40));

        Assert.NotEqual(first.Id, again.Id);
        Assert.Equal(BookingStatus.Cancelled, (await Service().GetAsync(_alice, first.Id, _ct)).Status);
        Assert.Equal(BookingStatus.PendingPayment, again.Status);
    }

    [Fact]
    public async Task Birth_profile_must_be_mine()
    {
        var bobsProfile = new BirthProfile
        {
            UserId = _bob,
            Label = "Self",
            Name = "Bob",
            Gender = Gender.Male,
            BirthDateLocal = new DateOnly(1990, 1, 1),
            PlaceName = "Kanpur",
            TimeZoneId = "Asia/Kolkata",
        };
        _db.BirthProfiles.Add(bobsProfile);
        await _db.SaveChangesAsync(_ct);

        await Assert.ThrowsAsync<NotFoundException>(() => BookAsync(_alice, At(8, 10, 40), bobsProfile.Id));
        var booking = await BookAsync(_bob, At(8, 10, 40), bobsProfile.Id);
        Assert.Equal("Bob", booking.BirthProfile!.Name);
    }

    [Fact]
    public async Task Inactive_type_cannot_be_booked()
    {
        var type = await _db.ConsultationTypes.SingleAsync(_ct);
        type.IsActive = false;
        await _db.SaveChangesAsync(_ct);

        await Assert.ThrowsAsync<NotFoundException>(() => BookAsync(_alice, At(8, 10, 40)));
    }

    [Fact]
    public async Task Pending_hold_can_be_cancelled_any_time()
    {
        var held = await BookAsync(_alice, At(7, 12, 40)); // today, well within 24 h

        var cancelled = await Service().CancelAsync(_alice, held.Id, new CancelBookingRequest(null), _ct);

        Assert.Equal(BookingStatus.Cancelled, cancelled.Status);
        Assert.Contains("12:40", await FreeTimesAsync(7));
    }

    [Fact]
    public async Task Confirmed_booking_cancels_only_up_to_24_hours_before()
    {
        var booking = await BookConfirmedAsync(_alice, At(9, 10, 0)); // Wed 10:00, 52 h away

        Assert.True(booking.CanCancel);
        Assert.Equal(At(8, 10, 0), booking.CancelUntil);

        _clock.SetUtcNow(At(8, 9, 59));
        Assert.True((await Service().GetAsync(_alice, booking.Id, _ct)).CanCancel);

        _clock.SetUtcNow(At(8, 10, 1));
        var ex = await Assert.ThrowsAsync<ConflictException>(() => Service().CancelAsync(_alice, booking.Id, new CancelBookingRequest("busy"), _ct));
        Assert.Equal("consultation.cancel_window_closed", ex.Code);
        Assert.Contains("24 hours", ex.Title, StringComparison.Ordinal);
        Assert.False((await Service().GetAsync(_alice, booking.Id, _ct)).CanCancel);

        var later = await BookConfirmedAsync(_alice, At(12, 10, 0));
        var cancelled = await Service().CancelAsync(_alice, later.Id, new CancelBookingRequest("busy"), _ct);
        Assert.Equal(BookingStatus.Cancelled, cancelled.Status);
        Assert.Equal("busy", cancelled.CancelReason);
    }

    [Fact]
    public async Task Reschedule_moves_a_confirmed_booking_once_up_to_12_hours_before()
    {
        var booking = await BookConfirmedAsync(_alice, At(9, 10, 0));

        var moved = await Service().RescheduleAsync(_alice, booking.Id, new RescheduleBookingRequest(At(9, 14, 0)), _ct);

        Assert.Equal(At(9, 14, 0), moved.StartAt);
        Assert.Equal(At(9, 14, 30), moved.EndAt);
        Assert.Equal(0, moved.ReschedulesLeft);
        Assert.False(moved.CanReschedule);
        Assert.Contains("10:00", await FreeTimesAsync(9));
        Assert.DoesNotContain("14:00", await FreeTimesAsync(9));

        var again = await Assert.ThrowsAsync<ConflictException>(() => Service().RescheduleAsync(_alice, booking.Id, new RescheduleBookingRequest(At(9, 16, 0)), _ct));
        Assert.Equal("consultation.reschedule_limit", again.Code);
    }

    [Fact]
    public async Task Reschedule_blocked_inside_12_hours()
    {
        var booking = await BookConfirmedAsync(_alice, At(9, 10, 0));
        _clock.SetUtcNow(At(8, 22, 1));

        var ex = await Assert.ThrowsAsync<ConflictException>(() => Service().RescheduleAsync(_alice, booking.Id, new RescheduleBookingRequest(At(10, 10, 0)), _ct));

        Assert.Equal("consultation.reschedule_window_closed", ex.Code);
    }

    [Fact]
    public async Task Reschedule_needs_a_free_slot_and_a_confirmed_booking()
    {
        var mine = await BookConfirmedAsync(_alice, At(9, 10, 0));
        await BookConfirmedAsync(_bob, At(9, 10, 40));
        var pending = await BookAsync(_bob, At(9, 12, 0));

        var taken = await Assert.ThrowsAsync<ConflictException>(() => Service().RescheduleAsync(_alice, mine.Id, new RescheduleBookingRequest(At(9, 10, 40)), _ct));
        var notConfirmed = await Assert.ThrowsAsync<ConflictException>(() => Service().RescheduleAsync(_bob, pending.Id, new RescheduleBookingRequest(At(9, 16, 0)), _ct));

        Assert.Equal("consultation.slot_unavailable", taken.Code);
        Assert.Equal("consultation.not_reschedulable", notConfirmed.Code);
    }

    [Fact]
    public async Task Meet_link_shows_to_the_user_only_when_confirmed()
    {
        var pending = await BookAsync(_alice, At(8, 10, 0));
        var confirmed = await BookConfirmedAsync(_bob, At(8, 12, 0));
        const string link = "https://meet.google.com/abc-defg-hij";

        await Admin().SetMeetLinkAsync(_adminId, null, pending.Id, new SetMeetLinkRequest(link), _ct);
        await Admin().SetMeetLinkAsync(_adminId, null, confirmed.Id, new SetMeetLinkRequest(link), _ct);

        Assert.Null((await Service().GetAsync(_alice, pending.Id, _ct)).MeetLink);
        var bobs = await Service().GetAsync(_bob, confirmed.Id, _ct);
        Assert.Equal(link, bobs.MeetLink);
        Assert.Equal(At(8, 11, 45), bobs.JoinOpensAt);
    }

    [Fact]
    public async Task Availability_change_applies_to_slots_at_once()
    {
        await Admin().SaveAvailabilityAsync(_adminId, null, new SaveAvailabilityRequest(
            [new AvailabilityWindowDto(DayOfWeek.Tuesday, new TimeOnly(16, 0), new TimeOnly(17, 0), true)]), _ct);

        Assert.Equal(["16:00"], await FreeTimesAsync(8));
        Assert.Empty(await FreeTimesAsync(9));
    }

    [Fact]
    public async Task Blocked_period_hides_slots_and_reports_overlapping_bookings()
    {
        var booking = await BookConfirmedAsync(_alice, At(8, 10, 0));

        var created = await Admin().CreateBlockedAsync(_adminId, null, new CreateBlockedPeriodRequest(At(8, 0, 0), At(9, 0, 0), "Travel"), _ct);

        Assert.Empty(await FreeTimesAsync(8));
        Assert.Equal(booking.Id, Assert.Single(created.OverlappingBookings).Id);
        await Admin().DeleteBlockedAsync(_adminId, null, created.Period.Id, _ct);
        Assert.NotEmpty(await FreeTimesAsync(8));
    }

    [Fact]
    public async Task Admin_closes_bookings_only_after_they_start()
    {
        var booking = await BookConfirmedAsync(_alice, At(8, 10, 0));

        var early = await Assert.ThrowsAsync<ConflictException>(() => Admin().CompleteAsync(_adminId, null, booking.Id, _ct));
        Assert.Equal("consultation.not_started", early.Code);

        _clock.SetUtcNow(At(8, 10, 5));
        var done = await Admin().NoShowAsync(_adminId, null, booking.Id, _ct);
        Assert.Equal(BookingStatus.NoShow, done.Booking.Status);
        var page = await Service().ListMineAsync(_alice, new MyBookingsQuery { Scope = MyBookingsScope.Past }, _ct);
        Assert.Equal(booking.Id, Assert.Single(page.Items).Id);
    }

    [Fact]
    public async Task Admin_cancel_frees_the_slot_and_is_audited()
    {
        var booking = await BookConfirmedAsync(_alice, At(8, 10, 0));

        var cancelled = await Admin().CancelAsync(_adminId, null, booking.Id, new AdminCancelBookingRequest("Astrologer unwell"), _ct);

        Assert.Equal(BookingStatus.Cancelled, cancelled.Booking.Status);
        Assert.Equal("admin", cancelled.CancelledBy);
        Assert.Contains("10:00", await FreeTimesAsync(8));
        Assert.True(await _db.AuditLogs.AnyAsync(a => a.Action == "consultation.admin_cancel" && a.ActorId == _adminId, _ct));
        var list = await Service().ListMineAsync(_alice, new MyBookingsQuery { Scope = MyBookingsScope.Cancelled }, _ct);
        Assert.Equal("Astrologer unwell", Assert.Single(list.Items).CancelReason);
    }

    [Fact]
    public async Task Removed_type_keeps_old_bookings_readable()
    {
        var booking = await BookConfirmedAsync(_alice, At(8, 10, 0));

        await Admin().DeleteTypeAsync(_adminId, null, _typeId, _ct);

        Assert.Empty((await Service().GetCatalogAsync(_ct)).Types);
        Assert.Empty(await Admin().ListTypesAsync(null, _ct));
        Assert.Equal("Video", (await Service().GetAsync(_alice, booking.Id, _ct)).Type.NameEn);
    }

    [Fact]
    public async Task Price_change_does_not_touch_existing_bookings()
    {
        var booking = await BookConfirmedAsync(_alice, At(8, 10, 0));

        await Admin().UpdateTypeAsync(_adminId, null, _typeId, new SaveConsultationTypeRequest("Video", "वीडियो", 30, ConsultationMode.Video, 2500_00, true, 0), _ct);

        Assert.Equal(2100_00, (await Service().GetAsync(_alice, booking.Id, _ct)).PricePaise);
        Assert.Equal(2500_00, (await Service().GetCatalogAsync(_ct)).Types.Single().PricePaise);
    }
}
