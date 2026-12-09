using JyotishKalash.Domain.Common;

namespace JyotishKalash.Domain.Consultations;

public enum ConsultationMode
{
    Audio,
    Video,
}

/// <summary>
/// Booking life cycle: <see cref="PendingPayment"/> (slot held until <c>HoldExpiresAt</c>) → <see cref="Confirmed"/>
/// → <see cref="Completed"/> or <see cref="NoShow"/>. <see cref="Cancelled"/> by the user or an admin;
/// <see cref="Expired"/> when the hold lapsed unpaid.
/// </summary>
public enum BookingStatus
{
    PendingPayment,
    Confirmed,
    Completed,
    Cancelled,
    NoShow,
    Expired,
}

/// <summary>What happens when a payment is captured after its hold lapsed.</summary>
public enum LatePaymentPolicy
{
    /// <summary>Confirm the booking if its slot is still free, else refund in full.</summary>
    ReconfirmIfFree,

    /// <summary>Always refund in full; the booking stays expired.</summary>
    Refund,
}

/// <summary>A bookable consultation: duration, audio or video, fixed price. Removed types are soft-deleted so old bookings keep their name.</summary>
public sealed class ConsultationType : Entity, ISoftDeletable
{
    public Guid AstrologerId { get; set; }

    public required string NameEn { get; set; }

    public required string NameHi { get; set; }

    public int DurationMinutes { get; set; }

    public ConsultationMode Mode { get; set; }

    public long PricePaise { get; set; }

    public bool IsActive { get; set; } = true;

    public int SortOrder { get; set; }

    public bool IsDeleted { get; set; }

    public DateTimeOffset? DeletedAt { get; set; }
}

/// <summary>A weekly working window in the astrologer's home time zone (IST). A day can have several.</summary>
public sealed class AvailabilityRule : Entity
{
    public Guid AstrologerId { get; set; }

    public DayOfWeek DayOfWeek { get; set; }

    /// <summary>Local (IST) start, inclusive.</summary>
    public TimeOnly StartTime { get; set; }

    /// <summary>Local (IST) end, exclusive; later than <see cref="StartTime"/> on the same day.</summary>
    public TimeOnly EndTime { get; set; }

    public bool IsActive { get; set; } = true;
}

/// <summary>Time the astrologer is unavailable (leave, travel, festival). No slot may overlap it.</summary>
public sealed class BlockedPeriod : Entity
{
    public Guid AstrologerId { get; set; }

    public DateTimeOffset StartAt { get; set; }

    public DateTimeOffset EndAt { get; set; }

    public string? Reason { get; set; }
}

/// <summary>Booking rules of one astrologer.</summary>
public sealed class BookingSettings : Entity
{
    public Guid AstrologerId { get; set; }

    /// <summary>Free minutes kept after (and before) every session.</summary>
    public int BufferMinutes { get; set; } = 10;

    /// <summary>A slot must start at least this many hours from now.</summary>
    public int MinNoticeHours { get; set; } = 2;

    /// <summary>Slots are offered up to this many days ahead (IST dates, today = 0).</summary>
    public int MaxDaysAhead { get; set; } = 14;

    /// <summary>How long an unpaid booking holds its slot.</summary>
    public int HoldMinutes { get; set; } = 10;

    /// <summary>Users may cancel a confirmed booking up to this many hours before it starts.</summary>
    public int CancelBeforeHours { get; set; } = 24;

    /// <summary>Users may reschedule a confirmed booking up to this many hours before it starts.</summary>
    public int RescheduleBeforeHours { get; set; } = 12;

    /// <summary>How many times a user may reschedule one booking.</summary>
    public int MaxReschedules { get; set; } = 1;

    /// <summary>A payment captured after the hold lapsed: confirm if the slot is free, or always refund.</summary>
    public LatePaymentPolicy LatePaymentPolicy { get; set; } = LatePaymentPolicy.ReconfirmIfFree;
}

/// <summary>A user's consultation booking. Mode, price and times are copied from the type when booked.</summary>
public sealed class ConsultationBooking : Entity
{
    /// <summary>Statuses that occupy their time (a pending one only until its hold expires).</summary>
    public static readonly BookingStatus[] ActiveStatuses = [BookingStatus.PendingPayment, BookingStatus.Confirmed];

    /// <summary>Short reference shown to users and admins, e.g. <c>C-7K3M9Q</c>.</summary>
    public required string BookingNumber { get; set; }

    public Guid UserId { get; set; }

    public Guid AstrologerId { get; set; }

    public Guid ConsultationTypeId { get; set; }

    /// <summary>Whose chart the consultation is about; null if none chosen or the profile was deleted later.</summary>
    public Guid? BirthProfileId { get; set; }

    public DateTimeOffset StartAt { get; set; }

    public DateTimeOffset EndAt { get; set; }

    public ConsultationMode Mode { get; set; }

    public long PricePaise { get; set; }

    public BookingStatus Status { get; set; } = BookingStatus.PendingPayment;

    /// <summary>The user's question or notes for the astrologer.</summary>
    public string? Question { get; set; }

    /// <summary>Google Meet link, added by an admin.</summary>
    public string? MeetLink { get; set; }

    /// <summary>When an unpaid hold lapses; null once confirmed.</summary>
    public DateTimeOffset? HoldExpiresAt { get; set; }

    public DateTimeOffset? ConfirmedAt { get; set; }

    public DateTimeOffset? CancelledAt { get; set; }

    public string? CancelReason { get; set; }

    /// <summary>Who cancelled: user, admin or system.</summary>
    public string? CancelledBy { get; set; }

    public DateTimeOffset? CompletedAt { get; set; }

    public int RescheduleCount { get; set; }

    public string? AdminNotes { get; set; }

    /// <summary>True when this booking blocks its time at <paramref name="now"/>.</summary>
    public bool OccupiesSlotAt(DateTimeOffset now) =>
        Status == BookingStatus.Confirmed || (Status == BookingStatus.PendingPayment && HoldExpiresAt > now);
}
