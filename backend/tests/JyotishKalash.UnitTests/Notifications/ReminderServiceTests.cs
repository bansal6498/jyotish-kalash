using JyotishKalash.Application.Notifications;
using JyotishKalash.Application.Poojas;
using JyotishKalash.Domain.Consultations;
using JyotishKalash.Domain.Notifications;

namespace JyotishKalash.UnitTests.Notifications;

public sealed class ReminderServiceTests : NotificationTestBase
{
    private ReminderService Reminders() => new(Db, Notifications(), Scheduler(), Microsoft.Extensions.Options.Options.Create(new PoojaOptions()));

    [Fact]
    public async Task The_24_hour_reminder_is_sent_once_however_often_the_sweep_runs()
    {
        var user = AddUser("+919800000001");
        AddDevice(user, "tok");
        AddBooking(user, Now.AddHours(23.5));

        Assert.Equal(1, await Reminders().SendDueAsync(Ct));
        Assert.Equal(0, await Reminders().SendDueAsync(Ct)); // a fresh service, as after a restart
        Clock.Advance(TimeSpan.FromMinutes(5));
        Assert.Equal(0, await Reminders().SendDueAsync(Ct));

        Assert.Single(Push.Sent);
        Assert.Equal(NotificationType.Reminder24h, Assert.Single(await StoredAsync(user)).Type);
    }

    [Fact]
    public async Task The_15_minute_reminder_follows_the_24_hour_one()
    {
        var user = AddUser("+919800000001");
        var start = Now.AddHours(23.5);
        AddBooking(user, start);

        await Reminders().SendDueAsync(Ct);
        Clock.Advance(start - Now - TimeSpan.FromMinutes(10)); // 10 minutes before the start
        await Reminders().SendDueAsync(Ct);
        await Reminders().SendDueAsync(Ct);

        Assert.Equal([NotificationType.Reminder24h, NotificationType.Reminder15m], (await StoredAsync(user)).Select(n => n.Type));
    }

    [Fact]
    public async Task Nothing_is_sent_before_the_window_or_for_bookings_that_are_not_confirmed()
    {
        var user = AddUser("+919800000001");
        AddBooking(user, Now.AddHours(30));
        AddBooking(user, Now.AddHours(23.5), BookingStatus.Cancelled);
        AddBooking(user, Now.AddHours(23.5), BookingStatus.PendingPayment);

        Assert.Equal(0, await Reminders().SendDueAsync(Ct));
    }

    [Fact]
    public async Task A_booking_made_inside_the_last_24_hours_skips_the_24_hour_reminder_but_gets_the_15_minute_one()
    {
        var user = AddUser("+919800000001");
        var start = Now.AddHours(23.5);
        AddBooking(user, start, confirmedAt: Now.AddMinutes(-1));

        Assert.Equal(0, await Reminders().SendDueAsync(Ct));
        Clock.Advance(start - Now - TimeSpan.FromMinutes(14));
        Assert.Equal(1, await Reminders().SendDueAsync(Ct));
        Assert.Equal(NotificationType.Reminder15m, Assert.Single(await StoredAsync(user)).Type);
    }

    [Fact]
    public async Task A_rescheduled_booking_is_reminded_for_its_new_time()
    {
        var user = AddUser("+919800000001");
        var id = AddBooking(user, Now.AddHours(10));
        var booking = await Db.ConsultationBookings.FindAsync([id], Ct);
        Clock.Advance(TimeSpan.FromMinutes(9 * 60 + 50)); // 10 minutes before the first time
        await Reminders().SendDueAsync(Ct);

        booking!.StartAt = Clock.GetUtcNow().AddMinutes(12);
        booking.EndAt = booking.StartAt.AddMinutes(30);
        await Db.SaveChangesAsync(Ct);
        Clock.Advance(TimeSpan.FromMinutes(1));
        await Reminders().SendDueAsync(Ct);

        Assert.Equal(2, (await StoredAsync(user)).Count(n => n.Type == NotificationType.Reminder15m));
    }
}
