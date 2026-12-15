using System.Text.RegularExpressions;
using FluentValidation;
using JyotishKalash.Application.Common;
using JyotishKalash.Application.Shop;
using JyotishKalash.Domain.Payments;
using JyotishKalash.Domain.Poojas;

namespace JyotishKalash.Application.Poojas;

/// <summary>Pooja settings (section <c>Pooja</c>).</summary>
public sealed class PoojaOptions
{
    public const string SectionName = "Pooja";

    /// <summary>Unpaid bookings lapse after this many hours.</summary>
    public int UnpaidExpiryHours { get; set; } = 24;

    /// <summary>How often the background job marks lapsed bookings as expired.</summary>
    public int ExpirySweepSeconds { get; set; } = 300;

    /// <summary>The pooja date is at least this many days after booking.</summary>
    public int MinDaysAhead { get; set; } = 2;

    /// <summary>The balance reminder is sent from this many days before the pooja date.</summary>
    public int BalanceReminderDaysBefore { get; set; } = 2;

    /// <summary>Reminders are not sent before this hour (IST), so nobody is woken at night.</summary>
    public int ReminderFromHour { get; set; } = 9;
}

// ---------- Catalogue (public) ----------

/// <param name="Id">Place id.</param>
/// <param name="NameEn">Place (English), e.g. "Kashi Vishwanath, Varanasi".</param>
/// <param name="NameHi">Place (Hindi).</param>
/// <param name="PricePaise">Price of the pooja at this place, in paise.</param>
public sealed record PoojaPlaceDto(Guid Id, string NameEn, string NameHi, long PricePaise);

/// <param name="Id">Pooja id.</param>
/// <param name="NameEn">Name (English).</param>
/// <param name="NameHi">Name (Hindi).</param>
/// <param name="ImageUrl">Image, if any.</param>
/// <param name="FromPricePaise">Lowest price over its places.</param>
/// <param name="DurationEn">Duration (English), e.g. "About 2 hours".</param>
/// <param name="DurationHi">Duration (Hindi).</param>
/// <param name="PlaceCount">Places it can be performed at.</param>
public sealed record PoojaListItemDto(Guid Id, string NameEn, string NameHi, string? ImageUrl, long FromPricePaise, string? DurationEn, string? DurationHi, int PlaceCount);

/// <param name="Id">Pooja id.</param>
/// <param name="NameEn">Name (English).</param>
/// <param name="NameHi">Name (Hindi).</param>
/// <param name="DescriptionEn">Description (English).</param>
/// <param name="DescriptionHi">Description (Hindi).</param>
/// <param name="BenefitsEn">Benefits (English).</param>
/// <param name="BenefitsHi">Benefits (Hindi).</param>
/// <param name="ImageUrl">Image.</param>
/// <param name="DurationEn">Duration (English).</param>
/// <param name="DurationHi">Duration (Hindi).</param>
/// <param name="Places">Places to choose from, with their prices.</param>
/// <param name="AdvanceEnabled">True when an advance can be paid first.</param>
/// <param name="AdvancePercent">Advance share of the price, when enabled.</param>
/// <param name="CancellationFeePercent">Share of what was paid that is kept when the user cancels.</param>
/// <param name="MaxParticipants">Most participants one booking can name.</param>
/// <param name="MinDaysAhead">The astrologer fixes the date at least this many days after booking.</param>
public sealed record PoojaDto(
    Guid Id, string NameEn, string NameHi, string? DescriptionEn, string? DescriptionHi, string? BenefitsEn, string? BenefitsHi, string? ImageUrl,
    string? DurationEn, string? DurationHi, IReadOnlyList<PoojaPlaceDto> Places, bool AdvanceEnabled, int AdvancePercent, int CancellationFeePercent,
    int MaxParticipants, int MinDaysAhead);

// ---------- Bookings ----------

/// <summary>One person the pooja is performed for. Every field is required.</summary>
/// <param name="Name">Full name.</param>
/// <param name="DateOfBirth">Date of birth.</param>
/// <param name="BirthTime">Time of birth, 24-hour <c>HH:mm</c>.</param>
/// <param name="BirthPlace">Place of birth (town or city).</param>
/// <param name="FatherName">Father's name.</param>
/// <param name="GrandfatherName">Grandfather's name.</param>
/// <param name="Gotra">Gotra.</param>
public sealed record PoojaParticipant(string Name, DateOnly DateOfBirth, string BirthTime, string BirthPlace, string FatherName, string GrandfatherName, string Gotra);

/// <param name="PoojaId">Pooja.</param>
/// <param name="PlaceId">One of the pooja's places.</param>
/// <param name="Participants">People the pooja is for (1 to the pooja's limit).</param>
/// <param name="SankalpText">Optional wish (sankalp).</param>
/// <param name="PreferredDate">Optional date the user would like; the astrologer fixes the date from the muhurat.</param>
/// <param name="PayAdvance">Pay the advance now instead of the full price (only when the pooja allows it).</param>
public sealed record CreatePoojaBookingRequest(
    Guid PoojaId, Guid PlaceId, IReadOnlyList<PoojaParticipant> Participants, string? SankalpText = null, DateOnly? PreferredDate = null, bool PayAdvance = false);

/// <summary>Book the same pooja again with the same participants and sankalp, at today's price.</summary>
/// <param name="PlaceId">Another place; default: the same place.</param>
/// <param name="PreferredDate">Optional preferred date.</param>
/// <param name="PayAdvance">Pay the advance now (only when the pooja allows it).</param>
public sealed record RebookPoojaRequest(Guid? PlaceId = null, DateOnly? PreferredDate = null, bool PayAdvance = false);

/// <param name="Reason">Optional reason.</param>
public sealed record CancelPoojaBookingRequest(string? Reason = null);

public sealed partial class PoojaParticipantValidator : AbstractValidator<PoojaParticipant>
{
    public PoojaParticipantValidator()
    {
        RuleFor(x => x.Name).NotEmpty().MaximumLength(100);
        RuleFor(x => x.DateOfBirth).NotEmpty().InclusiveBetween(new DateOnly(1900, 1, 1), DateOnly.FromDateTime(DateTime.UtcNow.AddDays(1)))
            .WithMessage("Enter a real date of birth.");
        RuleFor(x => x.BirthTime).NotEmpty().Matches(Time()).WithMessage("Use HH:mm (24-hour).");
        RuleFor(x => x.BirthPlace).NotEmpty().MaximumLength(150);
        RuleFor(x => x.FatherName).NotEmpty().MaximumLength(100);
        RuleFor(x => x.GrandfatherName).NotEmpty().MaximumLength(100);
        RuleFor(x => x.Gotra).NotEmpty().MaximumLength(60);
    }

    [GeneratedRegex("^([01][0-9]|2[0-3]):[0-5][0-9]$")]
    private static partial Regex Time();
}

public sealed class CreatePoojaBookingRequestValidator : AbstractValidator<CreatePoojaBookingRequest>
{
    public CreatePoojaBookingRequestValidator()
    {
        RuleFor(x => x.PoojaId).NotEmpty();
        RuleFor(x => x.PlaceId).NotEmpty();
        RuleFor(x => x.Participants).NotNull().Must(p => p is { Count: >= 1 and <= PoojaRules.MaxParticipantsLimit })
            .WithMessage($"Name between 1 and {PoojaRules.MaxParticipantsLimit} participants.");
        RuleForEach(x => x.Participants).SetValidator(new PoojaParticipantValidator());
        RuleFor(x => x.SankalpText).MaximumLength(500);
    }
}

public sealed class RebookPoojaRequestValidator : AbstractValidator<RebookPoojaRequest>
{
    public RebookPoojaRequestValidator() => RuleFor(x => x.PlaceId).NotEqual(Guid.Empty);
}

public sealed class CancelPoojaBookingRequestValidator : AbstractValidator<CancelPoojaBookingRequest>
{
    public CancelPoojaBookingRequestValidator() => RuleFor(x => x.Reason).MaximumLength(500);
}

/// <param name="PaymentId">Payment id.</param>
/// <param name="AmountPaise">Amount paid.</param>
/// <param name="RefundedPaise">Refunded so far.</param>
/// <param name="Status">Payment status.</param>
/// <param name="InvoiceNumber">Receipt number.</param>
/// <param name="PaidAt">Captured at (UTC).</param>
public sealed record PoojaBookingPaymentDto(Guid PaymentId, long AmountPaise, long RefundedPaise, PaymentStatus Status, string? InvoiceNumber, DateTimeOffset? PaidAt);

/// <param name="Id">Booking id (also the payment purpose id).</param>
/// <param name="BookingNumber">Short reference, e.g. P-7K3M9Q.</param>
/// <param name="Status">Current status.</param>
/// <param name="PoojaId">Pooja.</param>
/// <param name="PlaceId">Place.</param>
/// <param name="PoojaNameEn">Pooja name when booked (English).</param>
/// <param name="PoojaNameHi">Pooja name when booked (Hindi).</param>
/// <param name="PlaceNameEn">Place when booked (English).</param>
/// <param name="PlaceNameHi">Place when booked (Hindi).</param>
/// <param name="ImageUrl">Current pooja image.</param>
/// <param name="Participants">Participants.</param>
/// <param name="SankalpText">Sankalp.</param>
/// <param name="PreferredDate">Date the user asked for.</param>
/// <param name="PoojaDate">Date fixed by the astrologer (IST); null until then.</param>
/// <param name="MuhuratText">Muhurat time, as the astrologer wrote it.</param>
/// <param name="PricePaise">Price.</param>
/// <param name="PayAdvance">The user chose to pay an advance first.</param>
/// <param name="AdvancePaise">The advance (0 when paying in full).</param>
/// <param name="PaidPaise">Paid so far.</param>
/// <param name="BalancePaise">Still to pay.</param>
/// <param name="NextPaymentPaise">What the next payment would ask for (0 when nothing can be paid now).</param>
/// <param name="CanPay">True while a payment can be made (first payment, or the balance).</param>
/// <param name="CanCancel">True while the user can cancel in the app.</param>
/// <param name="CancellationFeePercent">Fee share kept on a user cancellation.</param>
/// <param name="CancellationFeePaise">Fee if cancelled now, or the fee kept once cancelled.</param>
/// <param name="CancelReason">Why it was cancelled.</param>
/// <param name="CertificateAvailable">True once completed: the certificate can be downloaded.</param>
/// <param name="CanRebook">True when the same pooja can be booked again.</param>
/// <param name="ExpiresAt">When an unpaid booking lapses.</param>
/// <param name="Payments">Payments applied, oldest first.</param>
/// <param name="CreatedAt">Booked at (UTC).</param>
/// <param name="CompletedAt">Completed at (UTC).</param>
public sealed record PoojaBookingDto(
    Guid Id, string BookingNumber, PoojaBookingStatus Status, Guid PoojaId, Guid PlaceId, string PoojaNameEn, string PoojaNameHi, string PlaceNameEn,
    string PlaceNameHi, string? ImageUrl, IReadOnlyList<PoojaParticipant> Participants, string? SankalpText, DateOnly? PreferredDate, DateOnly? PoojaDate,
    string? MuhuratText, long PricePaise, bool PayAdvance, long AdvancePaise, long PaidPaise, long BalancePaise, long NextPaymentPaise, bool CanPay,
    bool CanCancel, int CancellationFeePercent, long CancellationFeePaise, string? CancelReason, bool CertificateAvailable, bool CanRebook,
    DateTimeOffset? ExpiresAt, IReadOnlyList<PoojaBookingPaymentDto> Payments, DateTimeOffset CreatedAt, DateTimeOffset? CompletedAt);

/// <param name="Id">Booking id.</param>
/// <param name="BookingNumber">Short reference.</param>
/// <param name="Status">Current status.</param>
/// <param name="PoojaNameEn">Pooja (English).</param>
/// <param name="PoojaNameHi">Pooja (Hindi).</param>
/// <param name="PlaceNameEn">Place (English).</param>
/// <param name="PlaceNameHi">Place (Hindi).</param>
/// <param name="ImageUrl">Pooja image.</param>
/// <param name="PoojaDate">Fixed date, if set.</param>
/// <param name="PricePaise">Price.</param>
/// <param name="BalancePaise">Still to pay.</param>
/// <param name="CreatedAt">Booked at (UTC).</param>
public sealed record PoojaBookingListItemDto(
    Guid Id, string BookingNumber, PoojaBookingStatus Status, string PoojaNameEn, string PoojaNameHi, string PlaceNameEn, string PlaceNameHi, string? ImageUrl,
    DateOnly? PoojaDate, long PricePaise, long BalancePaise, DateTimeOffset CreatedAt);

// ---------- Admin ----------

/// <param name="Id">Place id.</param>
/// <param name="NameEn">Place (English).</param>
/// <param name="NameHi">Place (Hindi).</param>
/// <param name="PricePaise">Price here; null uses the pooja's price.</param>
/// <param name="SortOrder">Display order.</param>
/// <param name="IsActive">Offered to users.</param>
public sealed record AdminPoojaPlaceDto(Guid Id, string NameEn, string NameHi, long? PricePaise, int SortOrder, bool IsActive);

/// <param name="Id">Pooja id.</param>
/// <param name="NameEn">Name (English).</param>
/// <param name="NameHi">Name (Hindi).</param>
/// <param name="DescriptionEn">Description (English).</param>
/// <param name="DescriptionHi">Description (Hindi).</param>
/// <param name="BenefitsEn">Benefits (English).</param>
/// <param name="BenefitsHi">Benefits (Hindi).</param>
/// <param name="ImageUrl">Image.</param>
/// <param name="DurationEn">Duration (English).</param>
/// <param name="DurationHi">Duration (Hindi).</param>
/// <param name="PricePaise">Default price.</param>
/// <param name="AdvanceEnabled">Users may pay an advance first.</param>
/// <param name="AdvancePercent">Advance share (10–90).</param>
/// <param name="CancellationFeePercent">Kept on a user cancellation (0–100).</param>
/// <param name="MaxParticipants">Most participants per booking.</param>
/// <param name="SortOrder">Display order.</param>
/// <param name="IsActive">Shown in the app.</param>
/// <param name="Places">Places, in display order (inactive ones included).</param>
/// <param name="OpenBookings">Paid bookings not yet completed.</param>
public sealed record AdminPoojaDto(
    Guid Id, string NameEn, string NameHi, string? DescriptionEn, string? DescriptionHi, string? BenefitsEn, string? BenefitsHi, string? ImageUrl,
    string? DurationEn, string? DurationHi, long PricePaise, bool AdvanceEnabled, int AdvancePercent, int CancellationFeePercent, int MaxParticipants,
    int SortOrder, bool IsActive, IReadOnlyList<AdminPoojaPlaceDto> Places, int OpenBookings);

/// <param name="Id">Existing place id; null for a new place.</param>
/// <param name="NameEn">Place (English).</param>
/// <param name="NameHi">Place (Hindi).</param>
/// <param name="PricePaise">Price here; null uses the pooja's price.</param>
/// <param name="IsActive">Offered to users.</param>
public sealed record SavePoojaPlaceRequest(Guid? Id, string NameEn, string NameHi, long? PricePaise = null, bool IsActive = true);

/// <summary>Pooja fields. Places are listed in display order; a place left out is hidden (never deleted, bookings keep it).</summary>
/// <param name="NameEn">Name (English).</param>
/// <param name="NameHi">Name (Hindi).</param>
/// <param name="DescriptionEn">Description (English).</param>
/// <param name="DescriptionHi">Description (Hindi).</param>
/// <param name="BenefitsEn">Benefits (English).</param>
/// <param name="BenefitsHi">Benefits (Hindi).</param>
/// <param name="ImageUrl">Uploaded image URL.</param>
/// <param name="DurationEn">Duration (English).</param>
/// <param name="DurationHi">Duration (Hindi).</param>
/// <param name="PricePaise">Default price in paise.</param>
/// <param name="AdvanceEnabled">Let users pay an advance first.</param>
/// <param name="AdvancePercent">Advance share, 10–90.</param>
/// <param name="CancellationFeePercent">Kept on a user cancellation, 0–100.</param>
/// <param name="MaxParticipants">Most participants per booking, 1–20.</param>
/// <param name="SortOrder">Display order.</param>
/// <param name="IsActive">Shown in the app.</param>
/// <param name="Places">At least one place.</param>
public sealed record SavePoojaRequest(
    string NameEn, string NameHi, string? DescriptionEn, string? DescriptionHi, string? BenefitsEn, string? BenefitsHi, string? ImageUrl,
    string? DurationEn, string? DurationHi, long PricePaise, bool AdvanceEnabled, int AdvancePercent, int CancellationFeePercent, int MaxParticipants,
    int SortOrder, bool IsActive, IReadOnlyList<SavePoojaPlaceRequest> Places);

public sealed class SavePoojaRequestValidator : AbstractValidator<SavePoojaRequest>
{
    public const long MinPricePaise = 100_00;

    public const long MaxPricePaise = 10_00_000_00;

    public SavePoojaRequestValidator()
    {
        RuleFor(x => x.NameEn).NotEmpty().MaximumLength(200);
        RuleFor(x => x.NameHi).NotEmpty().MaximumLength(200);
        RuleFor(x => x.DescriptionEn).MaximumLength(4000);
        RuleFor(x => x.DescriptionHi).MaximumLength(4000);
        RuleFor(x => x.BenefitsEn).MaximumLength(4000);
        RuleFor(x => x.BenefitsHi).MaximumLength(4000);
        RuleFor(x => x.ImageUrl).Must(ShopRules.BeHttpsUrl).WithMessage("Use an uploaded image URL.");
        RuleFor(x => x.DurationEn).MaximumLength(60);
        RuleFor(x => x.DurationHi).MaximumLength(60);
        RuleFor(x => x.PricePaise).InclusiveBetween(MinPricePaise, MaxPricePaise);
        RuleFor(x => x.AdvancePercent).InclusiveBetween(PoojaRules.MinAdvancePercent, PoojaRules.MaxAdvancePercent);
        RuleFor(x => x.CancellationFeePercent).InclusiveBetween(0, 100);
        RuleFor(x => x.MaxParticipants).InclusiveBetween(1, PoojaRules.MaxParticipantsLimit);
        RuleFor(x => x.SortOrder).InclusiveBetween(0, 10_000);
        RuleFor(x => x.Places).NotNull().Must(p => p is { Count: >= 1 and <= 30 }).WithMessage("Add between 1 and 30 places.")
            .Must(p => p is null || p.Where(x => x.Id is not null).Select(x => x.Id).Distinct().Count() == p.Count(x => x.Id is not null))
            .WithMessage("List each place once.")
            .Must(p => p is null || p.Any(x => x.IsActive)).WithMessage("Keep at least one place active.");
        RuleForEach(x => x.Places).ChildRules(place =>
        {
            place.RuleFor(p => p.NameEn).NotEmpty().MaximumLength(150);
            place.RuleFor(p => p.NameHi).NotEmpty().MaximumLength(150);
            place.RuleFor(p => p.PricePaise).InclusiveBetween(MinPricePaise, MaxPricePaise).When(p => p.PricePaise is not null);
        });
    }
}

/// <summary>
/// Admin booking list (<c>?view=&amp;from=&amp;to=&amp;status=&amp;q=&amp;page=&amp;pageSize=</c>). Unpaid and expired bookings are
/// hidden unless a status asks for them.
/// </summary>
public sealed record AdminPoojaBookingsQuery
{
    /// <summary><c>awaitingDate</c> (paid, no date yet), <c>schedule</c> (dated, by pooja date) or empty for all.</summary>
    /// <example>schedule</example>
    public string? View { get; init; }

    /// <summary>First pooja date (IST), for the schedule.</summary>
    public DateOnly? From { get; init; }

    /// <summary>Last pooja date (IST), for the schedule.</summary>
    public DateOnly? To { get; init; }

    public PoojaBookingStatus? Status { get; init; }

    /// <summary>Booking number, or the user's name or phone.</summary>
    public string? Q { get; init; }

    public int Page { get; init; } = 1;

    public int PageSize { get; init; } = 50;
}

public sealed class AdminPoojaBookingsQueryValidator : AbstractValidator<AdminPoojaBookingsQuery>
{
    public AdminPoojaBookingsQueryValidator()
    {
        RuleFor(x => x.View).Must(v => v is null or "" or "awaitingDate" or "schedule").WithMessage("View must be awaitingDate or schedule.");
        RuleFor(x => x.To).GreaterThanOrEqualTo(x => x.From).When(x => x.From is not null && x.To is not null);
        RuleFor(x => x.Status).IsInEnum();
        RuleFor(x => x.Q).MaximumLength(100);
        RuleFor(x => x.Page).GreaterThanOrEqualTo(1);
        RuleFor(x => x.PageSize).InclusiveBetween(1, PageRequest.MaxPageSize);
    }
}

/// <param name="Id">Booking id.</param>
/// <param name="BookingNumber">Short reference.</param>
/// <param name="Status">Status.</param>
/// <param name="UserId">User.</param>
/// <param name="UserName">User's name.</param>
/// <param name="PoojaNameEn">Pooja (English).</param>
/// <param name="PlaceNameEn">Place (English).</param>
/// <param name="PreferredDate">Date the user asked for.</param>
/// <param name="PoojaDate">Fixed date.</param>
/// <param name="MuhuratText">Muhurat time.</param>
/// <param name="ParticipantCount">Participants.</param>
/// <param name="PricePaise">Price.</param>
/// <param name="PaidPaise">Paid so far.</param>
/// <param name="CreatedAt">Booked at (UTC).</param>
public sealed record AdminPoojaBookingListItem(
    Guid Id, string BookingNumber, PoojaBookingStatus Status, Guid UserId, string? UserName, string PoojaNameEn, string PlaceNameEn, DateOnly? PreferredDate,
    DateOnly? PoojaDate, string? MuhuratText, int ParticipantCount, long PricePaise, long PaidPaise, DateTimeOffset CreatedAt);

/// <param name="Booking">The booking as the user sees it.</param>
/// <param name="UserId">User.</param>
/// <param name="UserName">User's name.</param>
/// <param name="UserPhone">User's phone.</param>
/// <param name="AdminNotes">Team notes.</param>
/// <param name="CompletionOverrideReason">Why it was completed with a balance due.</param>
/// <param name="EarliestDate">Earliest date that can be set (IST).</param>
/// <param name="CanSchedule">The date can be set or changed now.</param>
/// <param name="CanComplete">It can be marked completed now (the date has come).</param>
/// <param name="CompleteNeedsOverride">Completing now needs a reason, because a balance is due.</param>
/// <param name="CanCancel">The admin can cancel it.</param>
public sealed record AdminPoojaBookingDto(
    PoojaBookingDto Booking, Guid UserId, string? UserName, string? UserPhone, string? AdminNotes, string? CompletionOverrideReason, DateOnly EarliestDate,
    bool CanSchedule, bool CanComplete, bool CompleteNeedsOverride, bool CanCancel);

/// <param name="PoojaDate">Date from the muhurat (IST), at least 2 days after booking.</param>
/// <param name="MuhuratText">Optional muhurat time, e.g. "6:15–7:30 am".</param>
public sealed record SchedulePoojaRequest(DateOnly PoojaDate, string? MuhuratText = null);

public sealed class SchedulePoojaRequestValidator : AbstractValidator<SchedulePoojaRequest>
{
    public SchedulePoojaRequestValidator()
    {
        RuleFor(x => x.PoojaDate).NotEmpty();
        RuleFor(x => x.MuhuratText).MaximumLength(100);
    }
}

/// <param name="OverrideReason">Required when a balance is still due. Audited.</param>
public sealed record CompletePoojaRequest(string? OverrideReason = null);

public sealed class CompletePoojaRequestValidator : AbstractValidator<CompletePoojaRequest>
{
    public CompletePoojaRequestValidator() => RuleFor(x => x.OverrideReason).MaximumLength(500);
}

/// <param name="Reason">Shown to the user. Audited.</param>
/// <param name="DeductFee">Keep the pooja's cancellation fee (as if the user cancelled); default refunds everything paid.</param>
public sealed record AdminCancelPoojaRequest(string Reason, bool DeductFee = false);

public sealed class AdminCancelPoojaRequestValidator : AbstractValidator<AdminCancelPoojaRequest>
{
    public AdminCancelPoojaRequestValidator() => RuleFor(x => x.Reason).NotEmpty().MaximumLength(500);
}

/// <param name="AdminNotes">Team notes; not shown to the user.</param>
public sealed record UpdatePoojaNotesRequest(string? AdminNotes);

public sealed class UpdatePoojaNotesRequestValidator : AbstractValidator<UpdatePoojaNotesRequest>
{
    public UpdatePoojaNotesRequestValidator() => RuleFor(x => x.AdminNotes).MaximumLength(2000);
}
