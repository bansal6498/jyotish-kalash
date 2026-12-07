using JyotishKalash.Application.Astrology;
using JyotishKalash.Application.Common;
using JyotishKalash.Domain.Astrologers;
using JyotishKalash.Domain.Consultations;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace JyotishKalash.Application.Consultations;

/// <summary>
/// Serialises changes to one astrologer's calendar. The SQL Server implementation runs <paramref name="action"/> in a
/// transaction holding an exclusive application lock per astrologer, so two requests can never both see a slot as free
/// and both take it. <paramref name="action"/> must load what it needs itself: it may run again on a transient failure,
/// with the change tracker cleared.
/// </summary>
public interface IScheduleLock
{
    Task<T> RunExclusiveAsync<T>(Guid astrologerId, Func<CancellationToken, Task<T>> action, CancellationToken cancellationToken);
}

/// <summary>Shared calendar logic: settings, slot input, availability checks and hold expiry.</summary>
public sealed class ConsultationScheduler(IAppDbContext db, TimeProvider timeProvider, IOptions<AstrologyOptions> astrology)
{
    public const int JoinOpensMinutesBefore = 15;

    public TimeZoneInfo Zone { get; } = TimeZoneInfo.FindSystemTimeZoneById(astrology.Value.HomeTimeZoneId);

    public DateTimeOffset Now => timeProvider.GetUtcNow();

    public DateOnly Today => SlotEngine.LocalDate(Now, Zone);

    /// <summary>The active astrologer shown in the app (the first one), or null.</summary>
    public Task<Astrologer?> GetPublicAstrologerAsync(CancellationToken cancellationToken) =>
        db.Astrologers.AsNoTracking().Where(a => a.IsActive).OrderBy(a => a.CreatedAt).FirstOrDefaultAsync(cancellationToken);

    /// <summary>The astrologer an admin manages: their linked one, or for the owner the first one.</summary>
    public async Task<Guid> ResolveAdminAstrologerAsync(Guid? astrologerId, CancellationToken cancellationToken)
    {
        var query = astrologerId is { } id
            ? db.Astrologers.AsNoTracking().Where(a => a.Id == id)
            : db.Astrologers.AsNoTracking().OrderBy(a => a.CreatedAt);
        return await query.Select(a => (Guid?)a.Id).FirstOrDefaultAsync(cancellationToken) ?? throw new NotFoundException(nameof(Astrologer));
    }

    /// <summary>The astrologer's settings; a default row is added (not saved) when none exists yet.</summary>
    public async Task<BookingSettings> GetSettingsAsync(Guid astrologerId, bool track, CancellationToken cancellationToken)
    {
        var query = track ? db.BookingSettings : db.BookingSettings.AsNoTracking();
        var settings = await query.FirstOrDefaultAsync(s => s.AstrologerId == astrologerId, cancellationToken);
        if (settings is null)
        {
            settings = new BookingSettings { AstrologerId = astrologerId };
            if (track)
            {
                db.BookingSettings.Add(settings);
            }
        }

        return settings;
    }

    /// <summary>Builds the slot engine input for a date range, leaving out <paramref name="excludeBookingId"/> (a booking being moved).</summary>
    public async Task<SlotRequest> BuildSlotRequestAsync(
        Guid astrologerId, int durationMinutes, DateOnly from, DateOnly to, BookingSettings settings, Guid? excludeBookingId, CancellationToken cancellationToken)
    {
        var now = Now;
        var rangeStart = SlotEngine.ToInstant(from, TimeOnly.MinValue, Zone).AddDays(-1);
        var rangeEnd = SlotEngine.ToInstant(to, TimeOnly.MinValue, Zone).AddDays(2);

        var windows = await db.AvailabilityRules.AsNoTracking()
            .Where(r => r.AstrologerId == astrologerId && r.IsActive)
            .Select(r => new SlotWindow(r.DayOfWeek, r.StartTime, r.EndTime))
            .ToListAsync(cancellationToken);

        var blocked = await db.BlockedPeriods.AsNoTracking()
            .Where(b => b.AstrologerId == astrologerId && b.EndAt > rangeStart && b.StartAt < rangeEnd)
            .Select(b => new BusyRange(b.StartAt, b.EndAt))
            .ToListAsync(cancellationToken);

        var booked = await db.ConsultationBookings.AsNoTracking()
            .Where(b => b.AstrologerId == astrologerId && b.EndAt > rangeStart && b.StartAt < rangeEnd
                && (b.Status == BookingStatus.Confirmed || (b.Status == BookingStatus.PendingPayment && b.HoldExpiresAt > now))
                && (excludeBookingId == null || b.Id != excludeBookingId))
            .Select(b => new BusyRange(b.StartAt, b.EndAt))
            .ToListAsync(cancellationToken);

        return new SlotRequest(from, to, durationMinutes, windows, blocked, booked,
            settings.BufferMinutes, settings.MinNoticeHours, settings.MaxDaysAhead, now, Zone);
    }

    /// <summary>Marks unpaid holds that have lapsed as Expired (optionally for one astrologer). Saves.</summary>
    public async Task<int> ExpireLapsedHoldsAsync(Guid? astrologerId, CancellationToken cancellationToken)
    {
        var now = Now;
        var lapsed = await db.ConsultationBookings
            .Where(b => b.Status == BookingStatus.PendingPayment && b.HoldExpiresAt <= now && (astrologerId == null || b.AstrologerId == astrologerId))
            .ToListAsync(cancellationToken);
        foreach (var booking in lapsed)
        {
            booking.Status = BookingStatus.Expired;
            booking.CancelledAt = now;
            booking.CancelledBy = "system";
            booking.CancelReason = "Payment not completed in time.";
        }

        if (lapsed.Count > 0)
        {
            await db.SaveChangesAsync(cancellationToken);
        }

        return lapsed.Count;
    }

    public DateTimeOffset InZone(DateTimeOffset instant) => SlotEngine.ToZone(instant, Zone);
}
