using System.Security.Cryptography;
using System.Text;
using JyotishKalash.Application.Consultations;
using JyotishKalash.Domain.Admins;
using JyotishKalash.Domain.Consultations;
using JyotishKalash.Domain.Payments;
using JyotishKalash.Domain.Poojas;
using JyotishKalash.Domain.Shop;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using JyotishKalash.Application.Common;

namespace JyotishKalash.Application.Notifications;

/// <summary>
/// Things that happen in the business flows that users (or the astrologer) are told about. Each call runs after the
/// change is saved and never throws: a failed notification must not undo a booking, payment or refund.
/// </summary>
public interface INotificationEvents
{
    /// <summary>A booking became confirmed (paid). Tells the user, repeats the Meet link if already set, emails the admins.</summary>
    Task BookingConfirmedAsync(Guid bookingId, CancellationToken cancellationToken);

    /// <summary>The astrologer added or changed the Meet link of a confirmed booking.</summary>
    Task MeetLinkAddedAsync(Guid bookingId, CancellationToken cancellationToken);

    /// <summary>A confirmed booking was cancelled, by the user or by the astrologer.</summary>
    Task BookingCancelledAsync(Guid bookingId, bool byAstrologer, CancellationToken cancellationToken);

    Task BookingRescheduledAsync(Guid bookingId, CancellationToken cancellationToken);

    Task RefundProcessedAsync(Guid refundId, CancellationToken cancellationToken);

    /// <summary>An attempt to pay failed and the purpose can still be paid for.</summary>
    Task PaymentFailedAsync(Guid paymentId, CancellationToken cancellationToken);

    /// <summary>A shop order was paid. Tells the buyer.</summary>
    Task ShopOrderPaidAsync(Guid orderId, CancellationToken cancellationToken);

    /// <summary>A shop order was shipped or delivered.</summary>
    Task ShopOrderProgressedAsync(Guid orderId, CancellationToken cancellationToken);

    /// <summary>A shop order was cancelled (by the buyer, the admin, or because it sold out).</summary>
    Task ShopOrderCancelledAsync(Guid orderId, bool byAdmin, CancellationToken cancellationToken);

    /// <summary>A pooja payment was applied. The first one tells the user and emails the admins (to fix the muhurat); a balance tells the user.</summary>
    Task PoojaPaidAsync(Guid bookingId, Guid paymentId, bool firstPayment, CancellationToken cancellationToken);

    /// <summary>The astrologer set or moved the pooja date.</summary>
    Task PoojaScheduledAsync(Guid bookingId, CancellationToken cancellationToken);

    /// <summary>The pooja was performed; the certificate can be downloaded.</summary>
    Task PoojaCompletedAsync(Guid bookingId, CancellationToken cancellationToken);

    /// <summary>A pooja booking was cancelled by the user or the admin.</summary>
    Task PoojaCancelledAsync(Guid bookingId, bool byAdmin, CancellationToken cancellationToken);
}

/// <inheritdoc />
public sealed partial class NotificationEvents(
    IAppDbContext db,
    INotificationService notifications,
    IEmailSender email,
    ConsultationScheduler scheduler,
    IOptions<NotificationOptions> options,
    ILogger<NotificationEvents> logger) : INotificationEvents
{
    public Task BookingConfirmedAsync(Guid bookingId, CancellationToken cancellationToken) => RunAsync(nameof(BookingConfirmedAsync), async () =>
    {
        var (booking, type, user) = await LoadAsync(bookingId, cancellationToken);
        var start = scheduler.InZone(booking.StartAt);
        await notifications.NotifyAsync(
            new NotifyRequest(booking.UserId, NotificationTemplates.BookingConfirmed(booking.Id, booking.BookingNumber, type.NameEn, type.NameHi, start), $"booking-confirmed:{booking.Id:N}"),
            cancellationToken);

        // A link added while the booking was still unpaid was kept quiet until now.
        if (booking.MeetLink is not null)
        {
            await SendMeetLinkAsync(booking, start, cancellationToken);
        }

        await EmailAdminsAsync(booking, type, user?.Name, start, cancellationToken);
    });

    public Task MeetLinkAddedAsync(Guid bookingId, CancellationToken cancellationToken) => RunAsync(nameof(MeetLinkAddedAsync), async () =>
    {
        var (booking, _, _) = await LoadAsync(bookingId, cancellationToken);
        if (booking.Status == BookingStatus.Confirmed && booking.MeetLink is not null)
        {
            await SendMeetLinkAsync(booking, scheduler.InZone(booking.StartAt), cancellationToken);
        }
    });

    public Task BookingCancelledAsync(Guid bookingId, bool byAstrologer, CancellationToken cancellationToken) => RunAsync(nameof(BookingCancelledAsync), async () =>
    {
        var (booking, _, _) = await LoadAsync(bookingId, cancellationToken);
        await notifications.NotifyAsync(
            new NotifyRequest(
                booking.UserId,
                NotificationTemplates.BookingCancelled(booking.Id, booking.BookingNumber, scheduler.InZone(booking.StartAt), byAstrologer, booking.CancelReason),
                $"booking-cancelled:{booking.Id:N}"),
            cancellationToken);
    });

    public Task BookingRescheduledAsync(Guid bookingId, CancellationToken cancellationToken) => RunAsync(nameof(BookingRescheduledAsync), async () =>
    {
        var (booking, type, _) = await LoadAsync(bookingId, cancellationToken);
        await notifications.NotifyAsync(
            new NotifyRequest(
                booking.UserId,
                NotificationTemplates.BookingRescheduled(booking.Id, type.NameEn, type.NameHi, scheduler.InZone(booking.StartAt)),
                $"booking-rescheduled:{booking.Id:N}:{booking.StartAt.UtcTicks}"),
            cancellationToken);
    });

    public Task RefundProcessedAsync(Guid refundId, CancellationToken cancellationToken) => RunAsync(nameof(RefundProcessedAsync), async () =>
    {
        var refund = await db.Refunds.AsNoTracking().FirstOrDefaultAsync(r => r.Id == refundId, cancellationToken);
        if (refund is null || refund.Status != RefundStatus.Processed)
        {
            return;
        }

        var payment = await db.Payments.AsNoTracking().FirstAsync(p => p.Id == refund.PaymentId, cancellationToken);
        await notifications.NotifyAsync(
            new NotifyRequest(payment.UserId, NotificationTemplates.RefundProcessed(payment.Id, payment.Description, refund.AmountPaise), $"refund:{refund.Id:N}"),
            cancellationToken);
    });

    public Task PaymentFailedAsync(Guid paymentId, CancellationToken cancellationToken) => RunAsync(nameof(PaymentFailedAsync), async () =>
    {
        var payment = await db.Payments.AsNoTracking().FirstOrDefaultAsync(p => p.Id == paymentId, cancellationToken);
        if (payment is null || payment.IsPaid)
        {
            return;
        }

        string retryPath;
        if (payment.PurposeType == PaymentPurposeType.ShopOrder)
        {
            var order = await db.ShopOrders.AsNoTracking().FirstOrDefaultAsync(o => o.Id == payment.PurposeId, cancellationToken);
            if (order is null || order.Status != ShopOrderStatus.PendingPayment || order.ExpiresAt <= scheduler.Now)
            {
                return;
            }

            retryPath = DeepLinks.ShopOrder(order.Id);
        }
        else if (payment.PurposeType == PaymentPurposeType.Consultation)
        {
            // The retry link is the booking, which offers "Pay" while its hold lasts. Past that there is nothing to retry.
            var booking = await db.ConsultationBookings.AsNoTracking().FirstOrDefaultAsync(b => b.Id == payment.PurposeId, cancellationToken);
            if (booking is null || booking.Status != BookingStatus.PendingPayment || booking.HoldExpiresAt <= scheduler.Now)
            {
                return;
            }

            retryPath = DeepLinks.Consultation(booking.Id);
        }
        else if (payment.PurposeType == PaymentPurposeType.Pooja)
        {
            var booking = await db.PoojaBookings.AsNoTracking().FirstOrDefaultAsync(b => b.Id == payment.PurposeId, cancellationToken);
            var payable = booking is not null && ((booking.Status == PoojaBookingStatus.PendingPayment && booking.ExpiresAt > scheduler.Now)
                || (booking.Status is PoojaBookingStatus.AdvancePaid or PoojaBookingStatus.Scheduled && booking.BalancePaise > 0));
            if (!payable)
            {
                return;
            }

            retryPath = DeepLinks.PoojaBooking(booking!.Id);
        }
        else
        {
            retryPath = DeepLinks.Payment(payment.Id);
        }

        // One push per payment, however many attempts fail while the user is still in checkout.
        await notifications.NotifyAsync(
            new NotifyRequest(payment.UserId, NotificationTemplates.PaymentFailed(retryPath, payment.Description, payment.AmountPaise), $"payment-failed:{payment.Id:N}"),
            cancellationToken);
    });

    public Task ShopOrderPaidAsync(Guid orderId, CancellationToken cancellationToken) => RunAsync(nameof(ShopOrderPaidAsync), async () =>
    {
        var order = await db.ShopOrders.AsNoTracking().FirstAsync(o => o.Id == orderId, cancellationToken);
        await notifications.NotifyAsync(
            new NotifyRequest(order.UserId, NotificationTemplates.OrderPaid(order.Id, order.OrderNumber, order.TotalPaise), $"order-paid:{order.Id:N}"),
            cancellationToken);
        await EmailAdminsAboutOrderAsync(order, cancellationToken);
    });

    public Task ShopOrderProgressedAsync(Guid orderId, CancellationToken cancellationToken) => RunAsync(nameof(ShopOrderProgressedAsync), async () =>
    {
        var order = await db.ShopOrders.AsNoTracking().FirstAsync(o => o.Id == orderId, cancellationToken);
        var request = order.Status switch
        {
            ShopOrderStatus.Shipped => new NotifyRequest(order.UserId,
                NotificationTemplates.OrderShipped(order.Id, order.OrderNumber, order.Courier ?? string.Empty, order.TrackingNumber ?? string.Empty),
                $"order-shipped:{order.Id:N}:{order.TrackingNumber}"),
            ShopOrderStatus.Delivered => new NotifyRequest(order.UserId, NotificationTemplates.OrderDelivered(order.Id, order.OrderNumber), $"order-delivered:{order.Id:N}"),
            _ => null,
        };
        if (request is not null)
        {
            await notifications.NotifyAsync(request, cancellationToken);
        }
    });

    public Task ShopOrderCancelledAsync(Guid orderId, bool byAdmin, CancellationToken cancellationToken) => RunAsync(nameof(ShopOrderCancelledAsync), async () =>
    {
        var order = await db.ShopOrders.AsNoTracking().FirstAsync(o => o.Id == orderId, cancellationToken);
        if (order.Status is not (ShopOrderStatus.Cancelled or ShopOrderStatus.Refunded) || (!byAdmin && order.Status == ShopOrderStatus.Cancelled))
        {
            // The buyer cancelling an unpaid order needs no message.
            return;
        }

        await notifications.NotifyAsync(
            new NotifyRequest(order.UserId, NotificationTemplates.OrderCancelled(order.Id, order.OrderNumber, order.Status == ShopOrderStatus.Refunded), $"order-cancelled:{order.Id:N}"),
            cancellationToken);
    });

    public Task PoojaPaidAsync(Guid bookingId, Guid paymentId, bool firstPayment, CancellationToken cancellationToken) => RunAsync(nameof(PoojaPaidAsync), async () =>
    {
        var booking = await db.PoojaBookings.AsNoTracking().FirstAsync(b => b.Id == bookingId, cancellationToken);
        var amount = await db.PoojaBookingPayments.AsNoTracking().Where(l => l.PaymentId == paymentId).Select(l => l.AmountPaise).FirstOrDefaultAsync(cancellationToken);
        var template = firstPayment
            ? NotificationTemplates.PoojaBooked(booking.Id, booking.BookingNumber, booking.PoojaNameEnSnapshot, booking.PoojaNameHiSnapshot, amount, booking.BalancePaise)
            : NotificationTemplates.PoojaPaid(booking.Id, booking.BookingNumber, booking.PoojaNameEnSnapshot, booking.PoojaNameHiSnapshot, amount);
        await notifications.NotifyAsync(new NotifyRequest(booking.UserId, template, $"pooja-paid:{paymentId:N}"), cancellationToken);
        if (firstPayment)
        {
            await EmailAdminsAboutPoojaAsync(booking, amount, cancellationToken);
        }
    });

    public Task PoojaScheduledAsync(Guid bookingId, CancellationToken cancellationToken) => RunAsync(nameof(PoojaScheduledAsync), async () =>
    {
        var booking = await db.PoojaBookings.AsNoTracking().FirstAsync(b => b.Id == bookingId, cancellationToken);
        if (booking.PoojaDate is not { } date || booking.Status != PoojaBookingStatus.Scheduled)
        {
            return;
        }

        // Date and muhurat are part of the key, so a moved date is announced again and the same date never twice.
        var fingerprint = Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes($"{date:yyyy-MM-dd}|{booking.MuhuratText}")))[..12];
        await notifications.NotifyAsync(
            new NotifyRequest(booking.UserId,
                NotificationTemplates.PoojaScheduled(booking.Id, booking.PoojaNameEnSnapshot, booking.PoojaNameHiSnapshot, date, booking.MuhuratText),
                $"pooja-scheduled:{booking.Id:N}:{fingerprint}"),
            cancellationToken);
    });

    public Task PoojaCompletedAsync(Guid bookingId, CancellationToken cancellationToken) => RunAsync(nameof(PoojaCompletedAsync), async () =>
    {
        var booking = await db.PoojaBookings.AsNoTracking().FirstAsync(b => b.Id == bookingId, cancellationToken);
        if (booking.Status != PoojaBookingStatus.Completed)
        {
            return;
        }

        await notifications.NotifyAsync(
            new NotifyRequest(booking.UserId, NotificationTemplates.PoojaCompleted(booking.Id, booking.PoojaNameEnSnapshot, booking.PoojaNameHiSnapshot),
                $"pooja-completed:{booking.Id:N}"),
            cancellationToken);
    });

    public Task PoojaCancelledAsync(Guid bookingId, bool byAdmin, CancellationToken cancellationToken) => RunAsync(nameof(PoojaCancelledAsync), async () =>
    {
        var booking = await db.PoojaBookings.AsNoTracking().FirstAsync(b => b.Id == bookingId, cancellationToken);
        if (booking.Status is not (PoojaBookingStatus.Cancelled or PoojaBookingStatus.Refunded) || (!byAdmin && booking.PaidPaise == 0))
        {
            // The user cancelling an unpaid booking needs no message.
            return;
        }

        var refund = booking.PaidPaise - booking.CancellationFeePaise;
        await notifications.NotifyAsync(
            new NotifyRequest(booking.UserId, NotificationTemplates.PoojaCancelled(booking.Id, booking.BookingNumber, byAdmin, refund, booking.CancellationFeePaise),
                $"pooja-cancelled:{booking.Id:N}"),
            cancellationToken);
    });

    /// <summary>Tells the owner and the astrologer about a new paid pooja booking so the muhurat date gets fixed. Names only; no phone or birth details.</summary>
    private async Task EmailAdminsAboutPoojaAsync(PoojaBooking booking, long paidPaise, CancellationToken cancellationToken)
    {
        var recipients = await db.AdminUsers.AsNoTracking()
            .Where(a => a.IsActive && (a.Role == AdminRole.Owner || (a.Role == AdminRole.Astrologer && a.AstrologerId == booking.AstrologerId)))
            .Select(a => a.Email)
            .ToListAsync(cancellationToken);
        if (recipients.Count == 0)
        {
            return;
        }

        if (!email.IsConfigured)
        {
            LogEmailNotConfigured(booking.BookingNumber);
            return;
        }

        var userName = await db.Users.IgnoreQueryFilters().AsNoTracking().Where(u => u.Id == booking.UserId).Select(u => u.Name).FirstOrDefaultAsync(cancellationToken);
        var lines = new List<string>
        {
            $"{(string.IsNullOrWhiteSpace(userName) ? "A user" : userName.Trim())} booked a pooja. Please fix the muhurat date.",
            string.Empty,
            $"Booking: {booking.BookingNumber}",
            $"Pooja: {booking.PoojaNameEnSnapshot}",
            $"Place: {booking.PlaceNameEnSnapshot}",
            $"Paid: {NotificationTemplates.Rupees(paidPaise)} of {NotificationTemplates.Rupees(booking.PriceSnapshotPaise)}",
        };
        if (booking.PreferredDate is { } preferred)
        {
            lines.Add($"Preferred date: {NotificationTemplates.DateEn(preferred)}");
        }

        if (Uri.TryCreate(options.Value.AdminBaseUrl, UriKind.Absolute, out var adminUrl))
        {
            lines.Add(string.Empty);
            lines.Add($"Open in admin: {new Uri(adminUrl, $"pooja/bookings/{booking.Id}")}");
        }

        await email.SendAsync(
            new EmailMessage(recipients, $"New pooja booking {booking.BookingNumber} · {booking.PoojaNameEnSnapshot}", string.Join('\n', lines)),
            cancellationToken);
    }

    private Task<NotifyOutcome> SendMeetLinkAsync(ConsultationBooking booking, DateTimeOffset startIst, CancellationToken cancellationToken)
    {
        // The link is part of the key, so a changed link is announced again and the same link never twice.
        var fingerprint = Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(booking.MeetLink!)))[..12];
        return notifications.NotifyAsync(
            new NotifyRequest(booking.UserId, NotificationTemplates.MeetLinkAdded(booking.Id, startIst), $"meet-link:{booking.Id:N}:{fingerprint}"),
            cancellationToken);
    }

    /// <summary>Tells the owner and the astrologer about a new (paid) booking. Names only; no phone numbers.</summary>
    private async Task EmailAdminsAsync(ConsultationBooking booking, ConsultationType type, string? userName, DateTimeOffset startIst, CancellationToken cancellationToken)
    {
        var recipients = await db.AdminUsers.AsNoTracking()
            .Where(a => a.IsActive && (a.Role == AdminRole.Owner || (a.Role == AdminRole.Astrologer && a.AstrologerId == booking.AstrologerId)))
            .Select(a => a.Email)
            .ToListAsync(cancellationToken);
        if (recipients.Count == 0)
        {
            return;
        }

        if (!email.IsConfigured)
        {
            LogEmailNotConfigured(booking.BookingNumber);
            return;
        }

        var lines = new List<string>
        {
            $"{(string.IsNullOrWhiteSpace(userName) ? "A user" : userName.Trim())} booked a consultation.",
            string.Empty,
            $"Booking: {booking.BookingNumber}",
            $"Type: {type.NameEn} ({booking.Mode}, {type.DurationMinutes} min)",
            $"When: {NotificationTemplates.WhenEn(startIst)} IST",
            $"Paid: {NotificationTemplates.Rupees(booking.PricePaise)}",
        };
        if (!string.IsNullOrWhiteSpace(booking.Question))
        {
            lines.Add($"Question: {NotificationTemplates.Truncate(booking.Question.Trim(), 300)}");
        }

        lines.Add(booking.MeetLink is null ? "Meet link: not added yet. Please add it in the admin panel." : "Meet link: added.");
        if (Uri.TryCreate(options.Value.AdminBaseUrl, UriKind.Absolute, out var adminUrl))
        {
            lines.Add(string.Empty);
            lines.Add($"Open in admin: {new Uri(adminUrl, "consultations")}");
        }

        await email.SendAsync(
            new EmailMessage(recipients, $"New booking {booking.BookingNumber} · {NotificationTemplates.WhenEn(startIst)}", string.Join('\n', lines)),
            cancellationToken);
    }

    /// <summary>Tells the owner and the astrologer that an order is paid and waits to be packed. Name and city only; no phone or street.</summary>
    private async Task EmailAdminsAboutOrderAsync(ShopOrder order, CancellationToken cancellationToken)
    {
        var recipients = await db.AdminUsers.AsNoTracking()
            .Where(a => a.IsActive && (a.Role == AdminRole.Owner || (a.Role == AdminRole.Astrologer && a.AstrologerId == order.AstrologerId)))
            .Select(a => a.Email)
            .ToListAsync(cancellationToken);
        if (recipients.Count == 0)
        {
            return;
        }

        if (!email.IsConfigured)
        {
            LogEmailNotConfigured(order.OrderNumber);
            return;
        }

        var items = await db.ShopOrderItems.AsNoTracking()
            .Where(i => i.OrderId == order.Id)
            .OrderBy(i => i.NameEnSnapshot)
            .Select(i => new { i.NameEnSnapshot, i.SkuSnapshot, i.Quantity })
            .ToListAsync(cancellationToken);
        var address = Shop.ShopOrderService.ReadAddress(order.AddressSnapshotJson);
        var buyer = address is null ? "A user" : address.Name.Trim();

        var lines = new List<string>
        {
            $"{buyer} placed an order. Please pack and ship it.",
            string.Empty,
            $"Order: {order.OrderNumber}",
            $"Paid: {NotificationTemplates.Rupees(order.TotalPaise)}",
        };
        if (address is not null)
        {
            lines.Add($"Ship to: {address.City}, {address.State}");
        }

        lines.Add(string.Empty);
        lines.AddRange(items.Select(i => $"- {i.NameEnSnapshot} ({i.SkuSnapshot}) × {i.Quantity}"));
        if (!string.IsNullOrWhiteSpace(order.Notes))
        {
            lines.Add(string.Empty);
            lines.Add($"Note: {NotificationTemplates.Truncate(order.Notes.Trim(), 300)}");
        }

        if (Uri.TryCreate(options.Value.AdminBaseUrl, UriKind.Absolute, out var adminUrl))
        {
            lines.Add(string.Empty);
            lines.Add($"Open in admin: {new Uri(adminUrl, "shop")}");
        }

        await email.SendAsync(
            new EmailMessage(recipients, $"New order {order.OrderNumber} · {NotificationTemplates.Rupees(order.TotalPaise)}", string.Join('\n', lines)),
            cancellationToken);
    }

    private async Task<(ConsultationBooking Booking, ConsultationType Type, JyotishKalash.Domain.Users.User? User)> LoadAsync(Guid bookingId, CancellationToken cancellationToken)
    {
        var booking = await db.ConsultationBookings.AsNoTracking().FirstAsync(b => b.Id == bookingId, cancellationToken);
        var type = await db.ConsultationTypes.IgnoreQueryFilters().AsNoTracking().FirstAsync(t => t.Id == booking.ConsultationTypeId, cancellationToken);
        var user = await db.Users.IgnoreQueryFilters().AsNoTracking().FirstOrDefaultAsync(u => u.Id == booking.UserId, cancellationToken);
        return (booking, type, user);
    }

    private async Task RunAsync(string name, Func<Task> action)
    {
        try
        {
            await action();
        }
        catch (OperationCanceledException)
        {
            throw;
        }
#pragma warning disable CA1031 // Telling people about a change must never fail the change itself.
        catch (Exception ex)
#pragma warning restore CA1031
        {
            LogEventFailed(ex, name);
        }
    }

    [LoggerMessage(Level = LogLevel.Warning, Message = "Notification event {Event} failed")]
    private partial void LogEventFailed(Exception exception, string @event);

    [LoggerMessage(Level = LogLevel.Information, Message = "SMTP is not set up; no alert email for {Reference}")]
    private partial void LogEmailNotConfigured(string reference);
}
