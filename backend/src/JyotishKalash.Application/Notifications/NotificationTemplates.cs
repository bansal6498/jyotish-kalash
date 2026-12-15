using System.Globalization;
using JyotishKalash.Domain.Notifications;

namespace JyotishKalash.Application.Notifications;

/// <summary>Deep-link paths the apps open. They are Expo Router paths of the mobile app.</summary>
public static class DeepLinks
{
    public static string Consultation(Guid bookingId) => $"/consultations/{bookingId}";

    public static string Payment(Guid paymentId) => $"/payments/{paymentId}";

    public static string ShopOrder(Guid orderId) => $"/shop/orders/{orderId}";

    public static string PoojaBooking(Guid bookingId) => $"/pooja/bookings/{bookingId}";

    public const string Inbox = "/notifications";

    public static IReadOnlyDictionary<string, string> To(string path) => new Dictionary<string, string> { ["path"] = path };
}

/// <summary>
/// Every notification text, in English and Hindi. Dates are shown in IST. Texts are plain strings, not resources: the
/// pushes are built on the server in the language of each device.
/// </summary>
public static class NotificationTemplates
{
    private static readonly string[] HiDays = ["रविवार", "सोमवार", "मंगलवार", "बुधवार", "गुरुवार", "शुक्रवार", "शनिवार"];

    private static readonly string[] HiMonths =
        ["जनवरी", "फ़रवरी", "मार्च", "अप्रैल", "मई", "जून", "जुलाई", "अगस्त", "सितंबर", "अक्टूबर", "नवंबर", "दिसंबर"];

    /// <summary>"Tue 15 Dec, 4:30 PM".</summary>
    public static string WhenEn(DateTimeOffset ist) =>
        string.Create(CultureInfo.InvariantCulture, $"{ist:ddd d MMM}, {ist:h:mm tt}");

    /// <summary>"मंगलवार, 15 दिसंबर, शाम 4:30 बजे".</summary>
    public static string WhenHi(DateTimeOffset ist) =>
        string.Create(CultureInfo.InvariantCulture, $"{HiDays[(int)ist.DayOfWeek]}, {ist.Day} {HiMonths[ist.Month - 1]}, {PartOfDayHi(ist.Hour)} {ClockHour(ist.Hour)}:{ist.Minute:00} बजे");

    public static string TimeEn(DateTimeOffset ist) => string.Create(CultureInfo.InvariantCulture, $"{ist:h:mm tt}");

    public static string TimeHi(DateTimeOffset ist) =>
        string.Create(CultureInfo.InvariantCulture, $"{PartOfDayHi(ist.Hour)} {ClockHour(ist.Hour)}:{ist.Minute:00} बजे");

    /// <summary>₹2,100 or ₹2,100.50, with Indian digit grouping.</summary>
    public static string Rupees(long paise)
    {
        var rupees = paise / 100;
        var rest = paise % 100;
        var digits = rupees.ToString(CultureInfo.InvariantCulture);
        var grouped = digits.Length <= 3
            ? digits
            : GroupLakhs(digits[..^3]) + "," + digits[^3..];
        return rest == 0 ? $"₹{grouped}" : string.Create(CultureInfo.InvariantCulture, $"₹{grouped}.{rest:00}");
    }

    public static NotifyTemplate BookingConfirmed(Guid bookingId, string number, string typeEn, string typeHi, DateTimeOffset startIst) => new(
        NotificationType.BookingConfirmed,
        NotificationCategory.Consultation,
        new NotificationContent(
            "Consultation confirmed",
            "परामर्श की पुष्टि हो गई",
            $"Your {typeEn} is booked for {WhenEn(startIst)} IST. Booking {number}.",
            $"आपका {typeHi} {WhenHi(startIst)} के लिए बुक हो गया है। बुकिंग {number}।"),
        DeepLinks.To(DeepLinks.Consultation(bookingId)));

    public static NotifyTemplate MeetLinkAdded(Guid bookingId, DateTimeOffset startIst) => new(
        NotificationType.MeetLinkAdded,
        NotificationCategory.Consultation,
        new NotificationContent(
            "Meeting link added",
            "मीटिंग लिंक जुड़ गया",
            $"The Google Meet link for your consultation on {WhenEn(startIst)} is ready. You can join from 15 minutes before the start.",
            $"आपके परामर्श ({WhenHi(startIst)}) का Google Meet लिंक तैयार है। शुरू होने से 15 मिनट पहले आप जुड़ सकते हैं।"),
        DeepLinks.To(DeepLinks.Consultation(bookingId)));

    public static NotifyTemplate Reminder24h(Guid bookingId, string typeEn, string typeHi, DateTimeOffset startIst) => new(
        NotificationType.Reminder24h,
        NotificationCategory.Consultation,
        new NotificationContent(
            "Consultation in 24 hours",
            "24 घंटे में आपका परामर्श",
            $"Reminder: your {typeEn} is on {WhenEn(startIst)} IST.",
            $"याद दिलाना: आपका {typeHi} {WhenHi(startIst)} है।"),
        DeepLinks.To(DeepLinks.Consultation(bookingId)));

    public static NotifyTemplate Reminder15m(Guid bookingId, string typeEn, string typeHi, DateTimeOffset startIst) => new(
        NotificationType.Reminder15m,
        NotificationCategory.Consultation,
        new NotificationContent(
            "Your consultation starts in 15 minutes",
            "15 मिनट में आपका परामर्श शुरू होगा",
            $"Your {typeEn} starts at {TimeEn(startIst)}. Tap to join.",
            $"आपका {typeHi} {TimeHi(startIst)} शुरू होगा। जुड़ने के लिए टैप करें।"),
        DeepLinks.To(DeepLinks.Consultation(bookingId)));

    /// <param name="reason">Shown when the astrologer cancelled and gave one.</param>
    /// <param name="byAstrologer">True when an admin cancelled; false when the user did.</param>
    public static NotifyTemplate BookingCancelled(Guid bookingId, string number, DateTimeOffset startIst, bool byAstrologer, string? reason)
    {
        var why = byAstrologer && !string.IsNullOrWhiteSpace(reason) ? Truncate(reason.Trim(), 120) : null;
        var enBy = byAstrologer ? " by the astrologer" : string.Empty;
        var hiBy = byAstrologer ? "ज्योतिषी द्वारा " : string.Empty;
        return new(
            NotificationType.BookingCancelled,
            NotificationCategory.Consultation,
            new NotificationContent(
                "Booking cancelled",
                "बुकिंग रद्द हो गई",
                $"Your booking {number} for {WhenEn(startIst)} was cancelled{enBy}.{(why is null ? string.Empty : $" Reason: {why}.")} Your payment will be refunded in full.",
                $"{WhenHi(startIst)} की आपकी बुकिंग {number} {hiBy}रद्द कर दी गई है।{(why is null ? string.Empty : $" कारण: {why}।")} आपका पूरा भुगतान वापस किया जाएगा।"),
            DeepLinks.To(DeepLinks.Consultation(bookingId)));
    }

    public static NotifyTemplate BookingRescheduled(Guid bookingId, string typeEn, string typeHi, DateTimeOffset newStartIst) => new(
        NotificationType.BookingRescheduled,
        NotificationCategory.Consultation,
        new NotificationContent(
            "Booking rescheduled",
            "बुकिंग का समय बदला",
            $"Your {typeEn} is now on {WhenEn(newStartIst)} IST.",
            $"आपका {typeHi} अब {WhenHi(newStartIst)} है।"),
        DeepLinks.To(DeepLinks.Consultation(bookingId)));

    public static NotifyTemplate RefundProcessed(Guid paymentId, string description, long amountPaise) => new(
        NotificationType.RefundProcessed,
        NotificationCategory.Payment,
        new NotificationContent(
            "Refund processed",
            "रिफ़ंड हो गया",
            $"{Rupees(amountPaise)} has been refunded for {description}. It can take 5–7 working days to show in your account.",
            $"{description} के लिए {Rupees(amountPaise)} का रिफ़ंड हो गया है। आपके खाते में दिखने में 5–7 कार्यदिवस लग सकते हैं।"),
        DeepLinks.To(DeepLinks.Payment(paymentId)));

    /// <param name="retryPath">Where the user can pay again, e.g. the booking while its hold lasts.</param>
    public static NotifyTemplate PaymentFailed(string retryPath, string description, long amountPaise) => new(
        NotificationType.PaymentFailed,
        NotificationCategory.Payment,
        new NotificationContent(
            "Payment failed",
            "भुगतान नहीं हो पाया",
            $"Your payment of {Rupees(amountPaise)} for {description} did not go through. Tap to try again.",
            $"{description} के {Rupees(amountPaise)} के भुगतान में समस्या आई। दोबारा कोशिश करने के लिए टैप करें।"),
        DeepLinks.To(retryPath));

    // Shop orders use the Payment toggle ("Payments and orders").
    public static NotifyTemplate OrderPaid(Guid orderId, string number, long totalPaise) => new(
        NotificationType.OrderPaid,
        NotificationCategory.Payment,
        new NotificationContent(
            "Order placed",
            "ऑर्डर हो गया",
            $"We received {Rupees(totalPaise)} for order {number}. We will let you know when it ships.",
            $"ऑर्डर {number} के लिए {Rupees(totalPaise)} मिल गए। भेजे जाने पर हम आपको बताएँगे।"),
        DeepLinks.To(DeepLinks.ShopOrder(orderId)));

    public static NotifyTemplate OrderShipped(Guid orderId, string number, string courier, string tracking) => new(
        NotificationType.OrderShipped,
        NotificationCategory.Payment,
        new NotificationContent(
            "Order shipped",
            "ऑर्डर भेज दिया गया",
            $"Order {number} is on its way with {courier}. Tracking number: {tracking}.",
            $"ऑर्डर {number} {courier} से भेज दिया गया है। ट्रैकिंग नंबर: {tracking}।"),
        DeepLinks.To(DeepLinks.ShopOrder(orderId)));

    public static NotifyTemplate OrderDelivered(Guid orderId, string number) => new(
        NotificationType.OrderDelivered,
        NotificationCategory.Payment,
        new NotificationContent(
            "Order delivered",
            "ऑर्डर पहुँच गया",
            $"Order {number} has been delivered. We hope it brings you blessings.",
            $"ऑर्डर {number} आप तक पहुँच गया है। आपको शुभ फल मिले।"),
        DeepLinks.To(DeepLinks.ShopOrder(orderId)));

    public static NotifyTemplate OrderCancelled(Guid orderId, string number, bool refunded) => new(
        NotificationType.OrderCancelled,
        NotificationCategory.Payment,
        new NotificationContent(
            "Order cancelled",
            "ऑर्डर रद्द हो गया",
            refunded ? $"Order {number} was cancelled. Your payment is being refunded in full." : $"Order {number} was cancelled.",
            refunded ? $"ऑर्डर {number} रद्द हो गया। आपका पूरा भुगतान वापस किया जा रहा है।" : $"ऑर्डर {number} रद्द हो गया।"),
        DeepLinks.To(DeepLinks.ShopOrder(orderId)));

    // Poojas use the Consultation toggle ("Bookings"): the date and certificate matter as much as a consultation's.
    public static NotifyTemplate PoojaBooked(Guid bookingId, string number, string poojaEn, string poojaHi, long paidPaise, long balancePaise) => new(
        NotificationType.PoojaBooked,
        NotificationCategory.Consultation,
        new NotificationContent(
            "Pooja booked",
            "पूजा बुक हो गई",
            balancePaise > 0
                ? $"We received {Rupees(paidPaise)} for {poojaEn} ({number}). {Rupees(balancePaise)} is due before the pooja. We will tell you the muhurat date soon."
                : $"We received {Rupees(paidPaise)} for {poojaEn} ({number}). We will tell you the muhurat date soon.",
            balancePaise > 0
                ? $"{poojaHi} ({number}) के लिए {Rupees(paidPaise)} मिल गए। पूजा से पहले {Rupees(balancePaise)} बाकी हैं। मुहूर्त की तिथि हम जल्द बताएँगे।"
                : $"{poojaHi} ({number}) के लिए {Rupees(paidPaise)} मिल गए। मुहूर्त की तिथि हम जल्द बताएँगे।"),
        DeepLinks.To(DeepLinks.PoojaBooking(bookingId)));

    public static NotifyTemplate PoojaPaid(Guid bookingId, string number, string poojaEn, string poojaHi, long paidPaise) => new(
        NotificationType.PoojaPaid,
        NotificationCategory.Consultation,
        new NotificationContent(
            "Pooja fully paid",
            "पूजा का पूरा भुगतान हो गया",
            $"We received the balance of {Rupees(paidPaise)} for {poojaEn} ({number}). Nothing more is due.",
            $"{poojaHi} ({number}) की बाकी राशि {Rupees(paidPaise)} मिल गई। अब कुछ बाकी नहीं है।"),
        DeepLinks.To(DeepLinks.PoojaBooking(bookingId)));

    public static NotifyTemplate PoojaScheduled(Guid bookingId, string poojaEn, string poojaHi, DateOnly date, string? muhurat) => new(
        NotificationType.PoojaScheduled,
        NotificationCategory.Consultation,
        new NotificationContent(
            "Pooja date fixed",
            "पूजा की तिथि तय हो गई",
            muhurat is null
                ? $"{poojaEn} will be performed on {DateEn(date)}, as per the muhurat."
                : $"{poojaEn} will be performed on {DateEn(date)}, muhurat {muhurat}.",
            muhurat is null
                ? $"{poojaHi} मुहूर्त के अनुसार {DateHi(date)} को संपन्न होगी।"
                : $"{poojaHi} {DateHi(date)} को संपन्न होगी, मुहूर्त {muhurat}।"),
        DeepLinks.To(DeepLinks.PoojaBooking(bookingId)));

    public static NotifyTemplate PoojaBalanceDue(Guid bookingId, string poojaEn, string poojaHi, DateOnly date, long balancePaise) => new(
        NotificationType.PoojaBalanceDue,
        NotificationCategory.Consultation,
        new NotificationContent(
            "Balance due for your pooja",
            "पूजा की बाकी राशि देय है",
            $"{Rupees(balancePaise)} is due for {poojaEn} on {DateEn(date)}. Tap to pay.",
            $"{DateHi(date)} की {poojaHi} के लिए {Rupees(balancePaise)} बाकी हैं। भुगतान के लिए टैप करें।"),
        DeepLinks.To(DeepLinks.PoojaBooking(bookingId)));

    public static NotifyTemplate PoojaCompleted(Guid bookingId, string poojaEn, string poojaHi) => new(
        NotificationType.PoojaCompleted,
        NotificationCategory.Consultation,
        new NotificationContent(
            "Pooja completed",
            "पूजा संपन्न हुई",
            $"{poojaEn} has been performed. Your certificate is ready to download.",
            $"{poojaHi} संपन्न हो गई है। आपका प्रमाण पत्र डाउनलोड के लिए तैयार है।"),
        DeepLinks.To(DeepLinks.PoojaBooking(bookingId)));

    public static NotifyTemplate PoojaCancelled(Guid bookingId, string number, bool byAdmin, long refundPaise, long feePaise) => new(
        NotificationType.PoojaCancelled,
        NotificationCategory.Consultation,
        new NotificationContent(
            "Pooja cancelled",
            "पूजा रद्द हो गई",
            (byAdmin ? $"Pooja booking {number} was cancelled by our team." : $"Pooja booking {number} was cancelled.")
                + (refundPaise > 0 ? $" {Rupees(refundPaise)} is being refunded" + (feePaise > 0 ? $" ({Rupees(feePaise)} cancellation fee kept)." : ".") : string.Empty),
            (byAdmin ? $"पूजा बुकिंग {number} हमारी टीम ने रद्द कर दी।" : $"पूजा बुकिंग {number} रद्द हो गई।")
                + (refundPaise > 0 ? $" {Rupees(refundPaise)} वापस किए जा रहे हैं" + (feePaise > 0 ? $" ({Rupees(feePaise)} रद्दीकरण शुल्क काटा गया)।" : "।") : string.Empty)),
        DeepLinks.To(DeepLinks.PoojaBooking(bookingId)));

    /// <summary>"Tue 15 Dec 2026".</summary>
    public static string DateEn(DateOnly date) => date.ToString("ddd d MMM yyyy", CultureInfo.InvariantCulture);

    /// <summary>"मंगलवार, 15 दिसंबर 2026".</summary>
    public static string DateHi(DateOnly date) =>
        string.Create(CultureInfo.InvariantCulture, $"{HiDays[(int)date.DayOfWeek]}, {date.Day} {HiMonths[date.Month - 1]} {date.Year}");

    public static NotifyTemplate Announcement(Guid announcementId, NotificationCategory category, NotificationContent content) => new(
        NotificationType.Announcement,
        category,
        content,
        DeepLinks.To(DeepLinks.Inbox),
        announcementId);

    /// <summary>Marks the text that stands for a short string cut to fit a column.</summary>
    public static string Truncate(string value, int max) => value.Length <= max ? value : value[..(max - 1)].TrimEnd() + "…";

    private static string GroupLakhs(string digits)
    {
        // Indian grouping: the part left of the last three digits is grouped in pairs.
        var parts = new Stack<string>();
        var rest = digits;
        while (rest.Length > 2)
        {
            parts.Push(rest[^2..]);
            rest = rest[..^2];
        }

        if (rest.Length > 0)
        {
            parts.Push(rest);
        }

        return string.Join(",", parts);
    }

    private static int ClockHour(int hour24) => hour24 % 12 == 0 ? 12 : hour24 % 12;

    private static string PartOfDayHi(int hour24) => hour24 switch
    {
        >= 4 and < 12 => "सुबह",
        >= 12 and < 16 => "दोपहर",
        >= 16 and < 20 => "शाम",
        _ => "रात",
    };
}
