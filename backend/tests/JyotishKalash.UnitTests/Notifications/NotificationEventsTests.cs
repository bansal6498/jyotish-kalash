using JyotishKalash.Domain.Admins;
using JyotishKalash.Domain.Consultations;
using JyotishKalash.Domain.Notifications;
using JyotishKalash.Domain.Payments;
using Microsoft.EntityFrameworkCore;

namespace JyotishKalash.UnitTests.Notifications;

public sealed class NotificationEventsTests : NotificationTestBase
{
    [Fact]
    public async Task A_confirmed_booking_notifies_the_user_repeats_a_waiting_meet_link_and_emails_both_admins()
    {
        var user = AddUser("+919800000001", name: "Priya");
        AddDevice(user, "tok");
        Db.AdminUsers.AddRange(
            new AdminUser { Name = "Owner", Email = "owner@test.local", Role = AdminRole.Owner },
            new AdminUser { Name = "Pt", Email = "pt@test.local", Role = AdminRole.Astrologer, AstrologerId = AstrologerId },
            new AdminUser { Name = "Other", Email = "other@test.local", Role = AdminRole.Astrologer, AstrologerId = Guid.NewGuid() },
            new AdminUser { Name = "Gone", Email = "gone@test.local", Role = AdminRole.Owner, IsActive = false });
        await Db.SaveChangesAsync(Ct);
        var id = AddBooking(user, Now.AddDays(2), meetLink: "https://meet.google.com/abc-defg-hij");

        await Events().BookingConfirmedAsync(id, Ct);
        await Events().BookingConfirmedAsync(id, Ct); // a retried fulfilment

        Assert.Equal([NotificationType.BookingConfirmed, NotificationType.MeetLinkAdded], (await StoredAsync(user)).Select(n => n.Type));
        var mail = Assert.Single(Email.Sent.Where(_ => true).Take(1));
        Assert.Equal(["owner@test.local", "pt@test.local"], mail.To.Order());
        Assert.Contains("Priya", mail.TextBody, StringComparison.Ordinal);
        Assert.DoesNotContain("+9198", mail.TextBody, StringComparison.Ordinal);
        Assert.Contains("https://admin.example.test/consultations", mail.TextBody, StringComparison.Ordinal);
    }

    [Fact]
    public async Task Without_smtp_the_user_is_still_notified()
    {
        var user = AddUser("+919800000001");
        Email.IsConfigured = false;
        Db.AdminUsers.Add(new AdminUser { Name = "Owner", Email = "owner@test.local", Role = AdminRole.Owner });
        await Db.SaveChangesAsync(Ct);

        await Events().BookingConfirmedAsync(AddBooking(user, Now.AddDays(2)), Ct);

        Assert.Empty(Email.Sent);
        Assert.Single(await StoredAsync(user));
    }

    [Fact]
    public async Task A_changed_meet_link_is_announced_again_but_the_same_link_is_not()
    {
        var user = AddUser("+919800000001");
        var id = AddBooking(user, Now.AddDays(2), meetLink: "https://meet.google.com/aaa");
        await Events().MeetLinkAddedAsync(id, Ct);
        await Events().MeetLinkAddedAsync(id, Ct);
        var booking = await Db.ConsultationBookings.FindAsync([id], Ct);
        booking!.MeetLink = "https://meet.google.com/bbb";
        await Db.SaveChangesAsync(Ct);
        await Events().MeetLinkAddedAsync(id, Ct);

        Assert.Equal(2, (await StoredAsync(user)).Count);
    }

    [Fact]
    public async Task A_failed_payment_is_announced_once_with_a_link_to_the_booking_while_it_can_still_be_paid()
    {
        var user = AddUser("+919800000001");
        var booking = AddBooking(user, Now.AddDays(2), BookingStatus.PendingPayment);
        var row = await Db.ConsultationBookings.FindAsync([booking], Ct);
        row!.HoldExpiresAt = Now.AddMinutes(8);
        var payment = new Payment
        {
            UserId = user, PurposeType = PaymentPurposeType.Consultation, PurposeId = booking, AmountPaise = 2100_00,
            Description = "Video consultation · C-1", RazorpayOrderId = "order_1", Status = PaymentStatus.Failed,
        };
        Db.Payments.Add(payment);
        await Db.SaveChangesAsync(Ct);

        await Events().PaymentFailedAsync(payment.Id, Ct);
        await Events().PaymentFailedAsync(payment.Id, Ct);

        var stored = Assert.Single(await StoredAsync(user));
        Assert.Equal(NotificationType.PaymentFailed, stored.Type);
        Assert.Contains($"/consultations/{booking}", stored.DataJson, StringComparison.Ordinal);
    }

    [Fact]
    public async Task A_failed_payment_is_not_announced_once_the_hold_has_lapsed()
    {
        var user = AddUser("+919800000001");
        var booking = AddBooking(user, Now.AddDays(2), BookingStatus.PendingPayment);
        (await Db.ConsultationBookings.FindAsync([booking], Ct))!.HoldExpiresAt = Now.AddMinutes(-1);
        var payment = new Payment
        {
            UserId = user, PurposeType = PaymentPurposeType.Consultation, PurposeId = booking, AmountPaise = 2100_00,
            Description = "Video", RazorpayOrderId = "order_2", Status = PaymentStatus.Failed,
        };
        Db.Payments.Add(payment);
        await Db.SaveChangesAsync(Ct);

        await Events().PaymentFailedAsync(payment.Id, Ct);

        Assert.Empty(await StoredAsync(user));
    }

    [Fact]
    public async Task A_processed_refund_is_announced_once_and_a_pending_one_not_at_all()
    {
        var user = AddUser("+919800000001");
        var payment = new Payment
        {
            UserId = user, PurposeType = PaymentPurposeType.Consultation, PurposeId = Guid.NewGuid(), AmountPaise = 2100_00,
            Description = "Video · C-1", RazorpayOrderId = "order_3", Status = PaymentStatus.Refunded,
        };
        var pending = new Refund { PaymentId = payment.Id, AmountPaise = 2100_00, Reason = "x", Status = RefundStatus.Pending };
        var done = new Refund { PaymentId = payment.Id, AmountPaise = 2100_00, Reason = "x", Status = RefundStatus.Processed };
        Db.Payments.Add(payment);
        Db.Refunds.AddRange(pending, done);
        await Db.SaveChangesAsync(Ct);

        await Events().RefundProcessedAsync(pending.Id, Ct);
        await Events().RefundProcessedAsync(done.Id, Ct);
        await Events().RefundProcessedAsync(done.Id, Ct);

        var stored = Assert.Single(await StoredAsync(user));
        Assert.Contains("₹2,100", stored.BodyEn, StringComparison.Ordinal);
    }

    [Fact]
    public async Task An_event_that_fails_never_throws_into_the_business_flow()
    {
        await Events().BookingConfirmedAsync(Guid.NewGuid(), Ct); // no such booking
        await Events().BookingCancelledAsync(Guid.NewGuid(), true, Ct);
    }
}
