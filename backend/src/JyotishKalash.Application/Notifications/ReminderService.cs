using JyotishKalash.Application.Common;
using JyotishKalash.Application.Consultations;
using JyotishKalash.Domain.Consultations;
using Microsoft.EntityFrameworkCore;

namespace JyotishKalash.Application.Notifications;

/// <summary>
/// Sends the 24 hour and 15 minute reminders. Each reminder is stored under a key made of the booking and its start time,
/// and the unique (UserId, DedupeKey) index lets only one send win. So running the sweep twice, restarting the API or
/// running two API instances never sends a reminder twice, and a rescheduled booking gets reminders for its new time.
/// </summary>
public sealed class ReminderService(IAppDbContext db, INotificationService notifications, ConsultationScheduler scheduler)
{
    /// <summary>A 24 hour reminder is skipped once it would arrive later than this after its time (e.g. after an outage).</summary>
    private static readonly TimeSpan Early = TimeSpan.FromHours(24);

    private static readonly TimeSpan EarlyLate = TimeSpan.FromHours(23);

    private static readonly TimeSpan Soon = TimeSpan.FromMinutes(15);

    /// <summary>Sends every reminder that is due now. Returns how many were sent.</summary>
    public async Task<int> SendDueAsync(CancellationToken cancellationToken)
    {
        var now = scheduler.Now;
        var bookings = await db.ConsultationBookings.AsNoTracking()
            .Where(b => b.Status == BookingStatus.Confirmed && b.StartAt > now && b.StartAt <= now.Add(Early))
            .OrderBy(b => b.StartAt)
            .Take(500)
            .ToListAsync(cancellationToken);
        if (bookings.Count == 0)
        {
            return 0;
        }

        var typeIds = bookings.Select(b => b.ConsultationTypeId).Distinct().ToList();
        var types = await db.ConsultationTypes.IgnoreQueryFilters().AsNoTracking()
            .Where(t => typeIds.Contains(t.Id))
            .ToDictionaryAsync(t => t.Id, cancellationToken);

        var sent = 0;
        foreach (var booking in bookings)
        {
            var type = types[booking.ConsultationTypeId];
            var untilStart = booking.StartAt - now;
            var start = scheduler.InZone(booking.StartAt);
            var ticks = booking.StartAt.UtcTicks;

            if (untilStart <= Soon)
            {
                var result = await notifications.NotifyAsync(
                    new NotifyRequest(booking.UserId, NotificationTemplates.Reminder15m(booking.Id, type.NameEn, type.NameHi, start), $"reminder15m:{booking.Id:N}:{ticks}"),
                    cancellationToken);
                sent += result.Stored ? 1 : 0;
            }
            else if (untilStart > EarlyLate && IsConfirmedBeforeWindow(booking))
            {
                var result = await notifications.NotifyAsync(
                    new NotifyRequest(booking.UserId, NotificationTemplates.Reminder24h(booking.Id, type.NameEn, type.NameHi, start), $"reminder24h:{booking.Id:N}:{ticks}"),
                    cancellationToken);
                sent += result.Stored ? 1 : 0;
            }
        }

        return sent;
    }

    /// <summary>
    /// A booking made, or moved, inside the last 24 hours before its start has just been announced; a "24 hours to go"
    /// reminder right after would only repeat that.
    /// </summary>
    private static bool IsConfirmedBeforeWindow(ConsultationBooking booking)
    {
        var windowOpens = booking.StartAt.Add(-Early);
        return (booking.ConfirmedAt ?? booking.CreatedAt) <= windowOpens
            && (booking.RescheduleCount == 0 || booking.UpdatedAt <= windowOpens);
    }
}
