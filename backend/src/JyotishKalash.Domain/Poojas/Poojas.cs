using JyotishKalash.Domain.Common;

namespace JyotishKalash.Domain.Poojas;

/// <summary>
/// A pooja the astrologer's team performs. Text is in English and Hindi. The date is not chosen by the user: the
/// astrologer fixes it from the muhurat after booking. Users pay in full unless the admin turns on an advance.
/// </summary>
public sealed class Pooja : Entity
{
    public Guid AstrologerId { get; set; }

    public required string NameEn { get; set; }

    public required string NameHi { get; set; }

    public string? DescriptionEn { get; set; }

    public string? DescriptionHi { get; set; }

    public string? BenefitsEn { get; set; }

    public string? BenefitsHi { get; set; }

    public string? ImageUrl { get; set; }

    /// <summary>Free text, e.g. "About 2 hours".</summary>
    public string? DurationEn { get; set; }

    public string? DurationHi { get; set; }

    /// <summary>Default price; a place may override it.</summary>
    public long PricePaise { get; set; }

    /// <summary>When true the user may pay <see cref="AdvancePercent"/> now and the balance before the pooja.</summary>
    public bool AdvanceEnabled { get; set; }

    /// <summary>Share of the price paid as advance (10–90). Used only when <see cref="AdvanceEnabled"/>.</summary>
    public int AdvancePercent { get; set; } = 50;

    /// <summary>Kept from what was paid when the user cancels (0–100).</summary>
    public int CancellationFeePercent { get; set; } = 20;

    /// <summary>Most participants one booking may name.</summary>
    public int MaxParticipants { get; set; } = 5;

    public int SortOrder { get; set; }

    public bool IsActive { get; set; } = true;

    public List<PoojaPlace> Places { get; } = [];
}

/// <summary>A place where a pooja can be performed, e.g. a temple. The user picks one when booking.</summary>
public sealed class PoojaPlace : Entity
{
    public Guid PoojaId { get; set; }

    public required string NameEn { get; set; }

    public required string NameHi { get; set; }

    /// <summary>Price at this place; null uses the pooja's price.</summary>
    public long? PricePaise { get; set; }

    public int SortOrder { get; set; }

    public bool IsActive { get; set; } = true;
}

/// <summary>
/// <see cref="PendingPayment"/> → <see cref="AdvancePaid"/> or <see cref="FullyPaid"/> → <see cref="Scheduled"/> (the
/// astrologer set the date; the balance may still be due) → <see cref="Completed"/>. <see cref="Expired"/> when never
/// paid; <see cref="Cancelled"/> when nothing was refunded; <see cref="Refunded"/> once a refund was asked of Razorpay.
/// </summary>
public enum PoojaBookingStatus
{
    PendingPayment,
    AdvancePaid,
    FullyPaid,
    Scheduled,
    Completed,
    Cancelled,
    Refunded,
    Expired,
}

/// <summary>A pooja booking. Price, names and the cancellation fee are copied when it is made.</summary>
public sealed class PoojaBooking : Entity
{
    public Guid AstrologerId { get; set; }

    /// <summary>Short reference shown to the user, e.g. <c>P-7K3M9Q</c>.</summary>
    public required string BookingNumber { get; set; }

    public Guid UserId { get; set; }

    public Guid PoojaId { get; set; }

    public Guid PlaceId { get; set; }

    public required string PoojaNameEnSnapshot { get; set; }

    public required string PoojaNameHiSnapshot { get; set; }

    public required string PlaceNameEnSnapshot { get; set; }

    public required string PlaceNameHiSnapshot { get; set; }

    /// <summary>Participants (name, birth details, father, grandfather, gotra) as JSON. Cleared when the account is deleted.</summary>
    public required string ParticipantsJson { get; set; }

    /// <summary>Optional wish (sankalp) read out during the pooja.</summary>
    public string? SankalpText { get; set; }

    /// <summary>A date the user would like (IST); the astrologer decides.</summary>
    public DateOnly? PreferredDate { get; set; }

    /// <summary>The date fixed by the astrologer from the muhurat (IST). Null until then.</summary>
    public DateOnly? PoojaDate { get; set; }

    /// <summary>Muhurat time as the astrologer writes it, e.g. "6:15–7:30 am".</summary>
    public string? MuhuratText { get; set; }

    public long PriceSnapshotPaise { get; set; }

    /// <summary>True when the user chose to pay an advance first.</summary>
    public bool PayAdvance { get; set; }

    /// <summary>The advance asked for; 0 when paying in full.</summary>
    public long AdvancePaise { get; set; }

    /// <summary>Sum of captured payments applied to the booking (see <see cref="Payments"/>).</summary>
    public long PaidPaise { get; set; }

    public int CancellationFeePercentSnapshot { get; set; }

    /// <summary>Fee kept when the booking was cancelled.</summary>
    public long CancellationFeePaise { get; set; }

    public PoojaBookingStatus Status { get; set; } = PoojaBookingStatus.PendingPayment;

    /// <summary>Notes for the team; not shown to the user.</summary>
    public string? AdminNotes { get; set; }

    public string? CancelReason { get; set; }

    /// <summary>Set when the admin completed it with a balance still due (audited with a reason).</summary>
    public string? CompletionOverrideReason { get; set; }

    /// <summary>The booking this one was copied from.</summary>
    public Guid? RebookedFromId { get; set; }

    /// <summary>Unpaid bookings lapse at this time.</summary>
    public DateTimeOffset ExpiresAt { get; set; }

    public DateTimeOffset? PaidAt { get; set; }

    public DateTimeOffset? FullyPaidAt { get; set; }

    public DateTimeOffset? ScheduledAt { get; set; }

    public DateTimeOffset? CompletedAt { get; set; }

    public DateTimeOffset? CancelledAt { get; set; }

    /// <summary>Optimistic concurrency between the user, the admin, the expiry job and payment capture.</summary>
    public byte[] RowVersion { get; set; } = [];

    public List<PoojaBookingPayment> Payments { get; } = [];

    public long BalancePaise => Math.Max(0, PriceSnapshotPaise - PaidPaise);

    public bool IsFullyPaid => PaidPaise >= PriceSnapshotPaise;

    /// <summary>Paid and not yet completed or closed.</summary>
    public bool IsActivePaid => Status is PoojaBookingStatus.AdvancePaid or PoojaBookingStatus.FullyPaid or PoojaBookingStatus.Scheduled;
}

/// <summary>A captured payment applied to a booking. The unique payment id makes applying a capture idempotent.</summary>
public sealed class PoojaBookingPayment : Entity
{
    public Guid BookingId { get; set; }

    public Guid PaymentId { get; set; }

    public long AmountPaise { get; set; }
}
