using System.Text.RegularExpressions;
using FluentValidation;
using JyotishKalash.Application.Common;
using JyotishKalash.Application.Payments;
using JyotishKalash.Domain.Consultations;

namespace JyotishKalash.Application.Consultations;

/// <summary><c>Consultations</c> configuration section.</summary>
public sealed class ConsultationOptions
{
    public const string SectionName = "Consultations";

    /// <summary>How often the background job expires unpaid holds.</summary>
    public int HoldSweepSeconds { get; set; } = 30;
}

// ---------- Public ----------

/// <summary>The astrologer as shown on the Consult tab.</summary>
/// <param name="Id">Astrologer id.</param>
/// <param name="DisplayNameEn">Name (English).</param>
/// <param name="DisplayNameHi">Name (Hindi).</param>
/// <param name="BioEn">Bio (English).</param>
/// <param name="BioHi">Bio (Hindi).</param>
/// <param name="PhotoUrl">Photo.</param>
/// <param name="Languages">Consultation languages (ISO 639-1).</param>
public sealed record ConsultAstrologerDto(Guid Id, string DisplayNameEn, string DisplayNameHi, string? BioEn, string? BioHi, string? PhotoUrl, IReadOnlyList<string> Languages);

/// <summary>A bookable consultation type.</summary>
/// <param name="Id">Type id.</param>
/// <param name="NameEn">Name (English).</param>
/// <param name="NameHi">Name (Hindi).</param>
/// <param name="DurationMinutes">Session length.</param>
/// <param name="Mode">audio or video.</param>
/// <param name="PricePaise">Fixed price in paise (INR).</param>
public sealed record ConsultationTypeDto(Guid Id, string NameEn, string NameHi, int DurationMinutes, ConsultationMode Mode, long PricePaise);

/// <summary>Rules users see before booking.</summary>
/// <param name="MinNoticeHours">Book at least this many hours ahead.</param>
/// <param name="MaxDaysAhead">Book at most this many days ahead.</param>
/// <param name="HoldMinutes">Minutes to pay before an unpaid booking is released.</param>
/// <param name="CancelBeforeHours">Cancel up to this many hours before the start.</param>
/// <param name="RescheduleBeforeHours">Reschedule up to this many hours before the start.</param>
/// <param name="MaxReschedules">Reschedules allowed per booking.</param>
public sealed record BookingRulesDto(int MinNoticeHours, int MaxDaysAhead, int HoldMinutes, int CancelBeforeHours, int RescheduleBeforeHours, int MaxReschedules);

/// <summary>Everything the Consult tab needs to start: astrologer, types and rules. Astrologer is null when none is active.</summary>
/// <param name="Astrologer">The astrologer.</param>
/// <param name="Types">Active types in display order.</param>
/// <param name="Rules">Booking rules.</param>
public sealed record ConsultationCatalogDto(ConsultAstrologerDto? Astrologer, IReadOnlyList<ConsultationTypeDto> Types, BookingRulesDto? Rules);

/// <summary>Free slots query. Dates are IST; the range is capped at 31 days and at the last bookable day.</summary>
public sealed record SlotsQuery
{
    /// <summary>Consultation type.</summary>
    public Guid TypeId { get; init; }

    /// <summary>First IST date; default today.</summary>
    /// <example>2026-12-07</example>
    public DateOnly? From { get; init; }

    /// <summary>Last IST date; default the last bookable day.</summary>
    /// <example>2026-12-20</example>
    public DateOnly? To { get; init; }
}

public sealed class SlotsQueryValidator : AbstractValidator<SlotsQuery>
{
    public SlotsQueryValidator()
    {
        RuleFor(x => x.TypeId).NotEmpty();
        RuleFor(x => x).Must(x => x.From is null || x.To is null || (x.To >= x.From && x.To.Value.DayNumber - x.From.Value.DayNumber <= 31))
            .WithName("to").WithMessage("'to' must be on or after 'from' and at most 31 days later.");
    }
}

/// <summary>A free slot. Times carry the IST offset (+05:30).</summary>
/// <param name="StartAt">Start.</param>
/// <param name="EndAt">End.</param>
public sealed record SlotDto(DateTimeOffset StartAt, DateTimeOffset EndAt);

/// <summary>Free slots of one IST day (empty list = nothing free).</summary>
/// <param name="Date">IST date.</param>
/// <param name="Slots">Free slots, earliest first.</param>
public sealed record SlotDayDto(DateOnly Date, IReadOnlyList<SlotDto> Slots);

// ---------- User bookings ----------

/// <summary>Book a slot. The price comes from the type on the server.</summary>
/// <param name="TypeId">Consultation type.</param>
/// <param name="StartAt">Slot start exactly as returned by <c>GET /consultations/slots</c>.</param>
/// <param name="BirthProfileId">Whose Kundli the consultation is about (one of my birth profiles).</param>
/// <param name="Question">Question or notes for the astrologer, up to 1000 characters.</param>
public sealed record CreateBookingRequest(Guid TypeId, DateTimeOffset StartAt, Guid? BirthProfileId, string? Question);

public sealed class CreateBookingRequestValidator : AbstractValidator<CreateBookingRequest>
{
    public const int MaxQuestionLength = 1000;

    public CreateBookingRequestValidator()
    {
        RuleFor(x => x.TypeId).NotEmpty();
        RuleFor(x => x.StartAt).NotEmpty();
        RuleFor(x => x.Question).MaximumLength(MaxQuestionLength);
    }
}

/// <summary>Move a confirmed booking to another free slot of the same type.</summary>
/// <param name="StartAt">New slot start, as returned by <c>GET /consultations/slots</c>.</param>
public sealed record RescheduleBookingRequest(DateTimeOffset StartAt);

public sealed class RescheduleBookingRequestValidator : AbstractValidator<RescheduleBookingRequest>
{
    public RescheduleBookingRequestValidator() => RuleFor(x => x.StartAt).NotEmpty();
}

/// <summary>Cancel a booking.</summary>
/// <param name="Reason">Optional reason, up to 500 characters.</param>
public sealed record CancelBookingRequest(string? Reason);

public sealed class CancelBookingRequestValidator : AbstractValidator<CancelBookingRequest>
{
    public CancelBookingRequestValidator() => RuleFor(x => x.Reason).MaximumLength(500);
}

/// <summary>Which of my bookings to list.</summary>
public enum MyBookingsScope
{
    /// <summary>Pending payment or confirmed, not yet ended; soonest first.</summary>
    Upcoming,

    /// <summary>Completed, no-show, or confirmed and already ended; latest first.</summary>
    Past,

    /// <summary>Cancelled or expired; latest first.</summary>
    Cancelled,
}

/// <summary>My bookings query.</summary>
public sealed record MyBookingsQuery
{
    /// <example>upcoming</example>
    public MyBookingsScope Scope { get; init; } = MyBookingsScope.Upcoming;

    /// <example>1</example>
    public int Page { get; init; } = 1;

    /// <example>20</example>
    public int PageSize { get; init; } = 20;
}

public sealed class MyBookingsQueryValidator : AbstractValidator<MyBookingsQuery>
{
    public MyBookingsQueryValidator()
    {
        RuleFor(x => x.Scope).IsInEnum();
        RuleFor(x => x.Page).GreaterThanOrEqualTo(1);
        RuleFor(x => x.PageSize).InclusiveBetween(1, PageRequest.MaxPageSize);
    }
}

/// <summary>The type a booking was made for (names kept even if the type was removed later).</summary>
/// <param name="Id">Type id.</param>
/// <param name="NameEn">Name (English).</param>
/// <param name="NameHi">Name (Hindi).</param>
/// <param name="DurationMinutes">Session length.</param>
public sealed record BookingTypeDto(Guid Id, string NameEn, string NameHi, int DurationMinutes);

/// <summary>The birth profile chosen for a booking.</summary>
/// <param name="Id">Birth profile id.</param>
/// <param name="Name">Person's name.</param>
/// <param name="Label">Relationship label.</param>
public sealed record BookingProfileDto(Guid Id, string Name, string Label);

/// <summary>One of my consultations. Times carry the IST offset.</summary>
/// <param name="Id">Booking id.</param>
/// <param name="BookingNumber">Reference, e.g. C-7K3M9Q.</param>
/// <param name="Type">Consultation type.</param>
/// <param name="Mode">audio or video.</param>
/// <param name="StartAt">Start.</param>
/// <param name="EndAt">End.</param>
/// <param name="PricePaise">Price in paise.</param>
/// <param name="Status">Booking status.</param>
/// <param name="Question">My question.</param>
/// <param name="BirthProfile">Chosen birth profile (null if none or deleted).</param>
/// <param name="AstrologerNameEn">Astrologer (English).</param>
/// <param name="AstrologerNameHi">Astrologer (Hindi).</param>
/// <param name="MeetLink">Google Meet link; only on confirmed bookings, once the astrologer adds it.</param>
/// <param name="JoinOpensAt">From when the join button shows (15 minutes before start).</param>
/// <param name="HoldExpiresAt">For pending payment: when the slot is released.</param>
/// <param name="CanCancel">Cancel allowed now.</param>
/// <param name="CancelUntil">Last moment a confirmed booking may be cancelled.</param>
/// <param name="CanReschedule">Reschedule allowed now.</param>
/// <param name="RescheduleUntil">Last moment it may be rescheduled.</param>
/// <param name="ReschedulesLeft">Reschedules left.</param>
/// <param name="CancelledAt">When cancelled.</param>
/// <param name="CancelReason">Why cancelled.</param>
/// <param name="CreatedAt">Booked at.</param>
/// <param name="Payment">The booking's payment (paid, failed or refunded); null before checkout.</param>
public sealed record MyBookingDto(
    Guid Id,
    string BookingNumber,
    BookingTypeDto Type,
    ConsultationMode Mode,
    DateTimeOffset StartAt,
    DateTimeOffset EndAt,
    long PricePaise,
    BookingStatus Status,
    string? Question,
    BookingProfileDto? BirthProfile,
    string AstrologerNameEn,
    string AstrologerNameHi,
    string? MeetLink,
    DateTimeOffset JoinOpensAt,
    DateTimeOffset? HoldExpiresAt,
    bool CanCancel,
    DateTimeOffset CancelUntil,
    bool CanReschedule,
    DateTimeOffset RescheduleUntil,
    int ReschedulesLeft,
    DateTimeOffset? CancelledAt,
    string? CancelReason,
    DateTimeOffset CreatedAt,
    PurposePaymentDto? Payment = null);

// ---------- Admin ----------

/// <summary>A consultation type as admins see it.</summary>
/// <param name="Id">Type id.</param>
/// <param name="NameEn">Name (English).</param>
/// <param name="NameHi">Name (Hindi).</param>
/// <param name="DurationMinutes">Session length.</param>
/// <param name="Mode">audio or video.</param>
/// <param name="PricePaise">Price in paise.</param>
/// <param name="IsActive">Offered in the app.</param>
/// <param name="SortOrder">Display order (lower first).</param>
public sealed record AdminConsultationTypeDto(Guid Id, string NameEn, string NameHi, int DurationMinutes, ConsultationMode Mode, long PricePaise, bool IsActive, int SortOrder);

/// <summary>Create or replace a consultation type. Existing bookings keep the price they were booked at.</summary>
/// <param name="NameEn">Name (English), 2–100 characters.</param>
/// <param name="NameHi">Name (Hindi), 2–100 characters.</param>
/// <param name="DurationMinutes">10–240 minutes, a multiple of 5.</param>
/// <param name="Mode">audio or video.</param>
/// <param name="PricePaise">Price in paise: ₹1 to ₹1,00,000.</param>
/// <param name="IsActive">Offered in the app.</param>
/// <param name="SortOrder">Display order.</param>
public sealed record SaveConsultationTypeRequest(string NameEn, string NameHi, int DurationMinutes, ConsultationMode Mode, long PricePaise, bool IsActive, int SortOrder);

public sealed class SaveConsultationTypeRequestValidator : AbstractValidator<SaveConsultationTypeRequest>
{
    public SaveConsultationTypeRequestValidator()
    {
        RuleFor(x => x.NameEn).NotEmpty().Length(2, 100);
        RuleFor(x => x.NameHi).NotEmpty().Length(2, 100);
        RuleFor(x => x.DurationMinutes).InclusiveBetween(10, 240).Must(d => d % 5 == 0).WithMessage("Duration must be a multiple of 5 minutes.");
        RuleFor(x => x.Mode).IsInEnum();
        RuleFor(x => x.PricePaise).InclusiveBetween(100, 100_000_00);
        RuleFor(x => x.SortOrder).InclusiveBetween(0, 1000);
    }
}

/// <summary>A weekly working window (IST).</summary>
/// <param name="DayOfWeek">Weekday.</param>
/// <param name="StartTime">Start, e.g. 10:00.</param>
/// <param name="EndTime">End, e.g. 19:00 (later than start, same day).</param>
/// <param name="IsActive">In use.</param>
public sealed record AvailabilityWindowDto(DayOfWeek DayOfWeek, TimeOnly StartTime, TimeOnly EndTime, bool IsActive);

/// <summary>The whole weekly schedule; replaces the current one.</summary>
/// <param name="Windows">Windows; up to 6 per day, not overlapping.</param>
public sealed record SaveAvailabilityRequest(IReadOnlyList<AvailabilityWindowDto> Windows);

public sealed class SaveAvailabilityRequestValidator : AbstractValidator<SaveAvailabilityRequest>
{
    public SaveAvailabilityRequestValidator()
    {
        RuleFor(x => x.Windows).NotNull();
        RuleForEach(x => x.Windows).ChildRules(w =>
        {
            w.RuleFor(x => x.DayOfWeek).IsInEnum();
            w.RuleFor(x => x.EndTime).GreaterThan(x => x.StartTime).WithMessage("End time must be after start time.");
        });
        RuleFor(x => x.Windows).Must(NoOverlaps).WithMessage("Windows on the same day must not overlap.")
            .Must(w => w is null || w.GroupBy(x => x.DayOfWeek).All(g => g.Count() <= 6)).WithMessage("At most 6 windows per day.");
    }

    private static bool NoOverlaps(IReadOnlyList<AvailabilityWindowDto>? windows) =>
        windows is null || windows.Where(w => w.IsActive).GroupBy(w => w.DayOfWeek).All(day =>
        {
            var sorted = day.OrderBy(w => w.StartTime).ToList();
            return sorted.Zip(sorted.Skip(1)).All(p => p.First.EndTime <= p.Second.StartTime);
        });
}

/// <summary>A blocked period.</summary>
/// <param name="Id">Id.</param>
/// <param name="StartAt">Start (IST offset).</param>
/// <param name="EndAt">End (IST offset).</param>
/// <param name="Reason">Why (internal).</param>
public sealed record BlockedPeriodDto(Guid Id, DateTimeOffset StartAt, DateTimeOffset EndAt, string? Reason);

/// <summary>Block time. Existing bookings inside it are not cancelled; the response lists them so they can be handled.</summary>
/// <param name="StartAt">Start.</param>
/// <param name="EndAt">End, after start, at most 90 days later.</param>
/// <param name="Reason">Why, up to 200 characters.</param>
public sealed record CreateBlockedPeriodRequest(DateTimeOffset StartAt, DateTimeOffset EndAt, string? Reason);

public sealed class CreateBlockedPeriodRequestValidator : AbstractValidator<CreateBlockedPeriodRequest>
{
    public CreateBlockedPeriodRequestValidator()
    {
        RuleFor(x => x.StartAt).NotEmpty();
        RuleFor(x => x.EndAt).GreaterThan(x => x.StartAt).WithMessage("End must be after start.");
        RuleFor(x => x).Must(x => x.EndAt - x.StartAt <= TimeSpan.FromDays(90)).WithName("endAt").WithMessage("A block can be at most 90 days long.");
        RuleFor(x => x.Reason).MaximumLength(200);
    }
}

/// <summary>Blocked period just created, with bookings it overlaps (not cancelled automatically).</summary>
/// <param name="Period">The period.</param>
/// <param name="OverlappingBookings">Active bookings inside it.</param>
public sealed record BlockedPeriodCreatedDto(BlockedPeriodDto Period, IReadOnlyList<AdminBookingListItem> OverlappingBookings);

/// <summary>Blocked periods query (IST dates; default from today).</summary>
public sealed record BlockedPeriodsQuery
{
    /// <example>2026-12-01</example>
    public DateOnly? From { get; init; }

    /// <example>2027-03-01</example>
    public DateOnly? To { get; init; }
}

public sealed class BlockedPeriodsQueryValidator : AbstractValidator<BlockedPeriodsQuery>
{
    public const int MaxRangeDays = 366;

    public BlockedPeriodsQueryValidator()
    {
        RuleFor(x => x.To).GreaterThanOrEqualTo(x => x.From).When(x => x.From is not null && x.To is not null)
            .WithMessage("'To' must be on or after 'From'.");
        RuleFor(x => x).Must(x => x.From is null || x.To is null || x.To.Value.DayNumber - x.From.Value.DayNumber <= MaxRangeDays)
            .OverridePropertyName("To").WithMessage($"Ask for at most {MaxRangeDays} days at a time.");
    }
}

/// <summary>Booking rules.</summary>
/// <param name="BufferMinutes">Gap between sessions, 0–120.</param>
/// <param name="MinNoticeHours">Minimum notice, 0–168 hours.</param>
/// <param name="MaxDaysAhead">Booking horizon, 1–90 days.</param>
/// <param name="HoldMinutes">Unpaid hold, 5–60 minutes.</param>
/// <param name="CancelBeforeHours">User cancellation cut-off, 0–168 hours before start.</param>
/// <param name="RescheduleBeforeHours">User reschedule cut-off, 0–168 hours before start.</param>
/// <param name="MaxReschedules">Reschedules per booking, 0–5.</param>
/// <param name="LatePaymentPolicy">Payment captured after the hold lapsed: <c>reconfirmIfFree</c> (confirm if the slot is still free, else refund) or <c>refund</c>.</param>
public sealed record BookingSettingsDto(int BufferMinutes, int MinNoticeHours, int MaxDaysAhead, int HoldMinutes, int CancelBeforeHours, int RescheduleBeforeHours, int MaxReschedules, LatePaymentPolicy LatePaymentPolicy = LatePaymentPolicy.ReconfirmIfFree);

public sealed class BookingSettingsDtoValidator : AbstractValidator<BookingSettingsDto>
{
    public BookingSettingsDtoValidator()
    {
        RuleFor(x => x.BufferMinutes).InclusiveBetween(0, 120);
        RuleFor(x => x.MinNoticeHours).InclusiveBetween(0, 168);
        RuleFor(x => x.MaxDaysAhead).InclusiveBetween(1, 90);
        RuleFor(x => x.HoldMinutes).InclusiveBetween(5, 60);
        RuleFor(x => x.CancelBeforeHours).InclusiveBetween(0, 168);
        RuleFor(x => x.RescheduleBeforeHours).InclusiveBetween(0, 168);
        RuleFor(x => x.MaxReschedules).InclusiveBetween(0, 5);
        RuleFor(x => x.LatePaymentPolicy).IsInEnum();
    }
}

/// <summary>Admin bookings query: by start time (IST dates), status and search (booking number, user name or phone digits).</summary>
public sealed record AdminBookingsQuery
{
    /// <example>2026-12-01</example>
    public DateOnly? From { get; init; }

    /// <example>2026-12-31</example>
    public DateOnly? To { get; init; }

    /// <example>confirmed</example>
    public BookingStatus? Status { get; init; }

    /// <example>C-7K3M</example>
    public string? Search { get; init; }

    /// <example>1</example>
    public int Page { get; init; } = 1;

    /// <example>20</example>
    public int PageSize { get; init; } = 20;
}

public sealed class AdminBookingsQueryValidator : AbstractValidator<AdminBookingsQuery>
{
    public AdminBookingsQueryValidator()
    {
        RuleFor(x => x.Status).IsInEnum();
        RuleFor(x => x.Search).MaximumLength(100);
        RuleFor(x => x.Page).GreaterThanOrEqualTo(1);
        RuleFor(x => x.PageSize).InclusiveBetween(1, PageRequest.MaxPageSize);
        RuleFor(x => x).Must(x => x.From is null || x.To is null || x.To >= x.From).WithName("to").WithMessage("'to' must be on or after 'from'.");
    }
}

/// <summary>Calendar range (IST dates, at most 42 days).</summary>
public sealed record AdminCalendarQuery
{
    /// <example>2026-12-07</example>
    public DateOnly From { get; init; }

    /// <example>2026-12-13</example>
    public DateOnly To { get; init; }
}

public sealed class AdminCalendarQueryValidator : AbstractValidator<AdminCalendarQuery>
{
    public AdminCalendarQueryValidator() =>
        RuleFor(x => x).Must(x => x.To >= x.From && x.To.DayNumber - x.From.DayNumber <= 42).WithName("to").WithMessage("Range must be 1 to 43 days.");
}

/// <summary>A booking in the admin list or calendar. Times carry the IST offset.</summary>
/// <param name="Id">Booking id.</param>
/// <param name="BookingNumber">Reference.</param>
/// <param name="UserId">User.</param>
/// <param name="UserName">User's name.</param>
/// <param name="UserPhone">User's phone (E.164).</param>
/// <param name="TypeNameEn">Type (English).</param>
/// <param name="TypeNameHi">Type (Hindi).</param>
/// <param name="Mode">audio or video.</param>
/// <param name="StartAt">Start.</param>
/// <param name="EndAt">End.</param>
/// <param name="PricePaise">Price in paise.</param>
/// <param name="Status">Status.</param>
/// <param name="HasMeetLink">Meet link set.</param>
public sealed record AdminBookingListItem(
    Guid Id,
    string BookingNumber,
    Guid UserId,
    string? UserName,
    string UserPhone,
    string TypeNameEn,
    string TypeNameHi,
    ConsultationMode Mode,
    DateTimeOffset StartAt,
    DateTimeOffset EndAt,
    long PricePaise,
    BookingStatus Status,
    bool HasMeetLink);

/// <summary>Short Kundli facts for the booking drawer (null when the Kundli has not been calculated yet).</summary>
/// <param name="LagnaSign">Ascendant sign.</param>
/// <param name="MoonSign">Moon sign.</param>
/// <param name="MoonNakshatra">Moon nakshatra.</param>
/// <param name="MoonPada">Pada.</param>
/// <param name="IsManglik">Manglik.</param>
public sealed record BookingKundliSummary(string LagnaSign, string MoonSign, string MoonNakshatra, int MoonPada, bool IsManglik);

/// <summary>Birth details of the chosen profile.</summary>
/// <param name="Id">Birth profile id (for the Kundli link).</param>
/// <param name="Name">Name.</param>
/// <param name="Label">Relationship label.</param>
/// <param name="BirthDate">Local birth date.</param>
/// <param name="BirthTime">Local birth time (null if unknown).</param>
/// <param name="PlaceName">Birth place.</param>
/// <param name="Kundli">Kundli summary, if calculated.</param>
public sealed record AdminBookingProfileDto(Guid Id, string Name, string Label, DateOnly BirthDate, TimeOnly? BirthTime, string PlaceName, BookingKundliSummary? Kundli);

/// <summary>Booking detail for the admin drawer.</summary>
/// <param name="Booking">List fields.</param>
/// <param name="UserEmail">User's email.</param>
/// <param name="Question">User's question.</param>
/// <param name="BirthProfile">Chosen birth profile.</param>
/// <param name="MeetLink">Google Meet link.</param>
/// <param name="AdminNotes">Internal notes.</param>
/// <param name="HoldExpiresAt">Unpaid hold expiry.</param>
/// <param name="RescheduleCount">Times rescheduled.</param>
/// <param name="CancelledAt">When cancelled.</param>
/// <param name="CancelReason">Why.</param>
/// <param name="CancelledBy">user, admin or system.</param>
/// <param name="CompletedAt">When marked completed / no-show.</param>
/// <param name="CreatedAt">Booked at.</param>
/// <param name="Payment">The booking's payment; null before checkout.</param>
public sealed record AdminBookingDetail(
    AdminBookingListItem Booking,
    string? UserEmail,
    string? Question,
    AdminBookingProfileDto? BirthProfile,
    string? MeetLink,
    string? AdminNotes,
    DateTimeOffset? HoldExpiresAt,
    int RescheduleCount,
    DateTimeOffset? CancelledAt,
    string? CancelReason,
    string? CancelledBy,
    DateTimeOffset? CompletedAt,
    DateTimeOffset CreatedAt,
    PurposePaymentDto? Payment = null);

/// <summary>Set or clear the Google Meet link.</summary>
/// <param name="MeetLink">https://meet.google.com/abc-defg-hij, or null to clear.</param>
public sealed partial record SetMeetLinkRequest(string? MeetLink)
{
    [GeneratedRegex(@"^https://meet\.google\.com/[a-z]{3}-[a-z]{4}-[a-z]{3}(\?[^\s]*)?$")]
    internal static partial Regex MeetUrl();
}

public sealed class SetMeetLinkRequestValidator : AbstractValidator<SetMeetLinkRequest>
{
    public SetMeetLinkRequestValidator() =>
        RuleFor(x => x.MeetLink).MaximumLength(200)
            .Must(l => string.IsNullOrWhiteSpace(l) || SetMeetLinkRequest.MeetUrl().IsMatch(l.Trim()))
            .WithMessage("Paste a Google Meet link like https://meet.google.com/abc-defg-hij.");
}

/// <summary>Internal notes on a booking.</summary>
/// <param name="AdminNotes">Up to 2000 characters; null clears.</param>
public sealed record SetAdminNotesRequest(string? AdminNotes);

public sealed class SetAdminNotesRequestValidator : AbstractValidator<SetAdminNotesRequest>
{
    public SetAdminNotesRequestValidator() => RuleFor(x => x.AdminNotes).MaximumLength(2000);
}

/// <summary>Cancel a booking as admin.</summary>
/// <param name="Reason">Shown to the user, 3–500 characters.</param>
public sealed record AdminCancelBookingRequest(string Reason);

public sealed class AdminCancelBookingRequestValidator : AbstractValidator<AdminCancelBookingRequest>
{
    public AdminCancelBookingRequestValidator() => RuleFor(x => x.Reason).NotEmpty().Length(3, 500);
}
