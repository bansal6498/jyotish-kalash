using System.Globalization;
using JyotishKalash.Domain.Notifications;

namespace JyotishKalash.Application.Notifications;

/// <summary>Deep-link paths the apps open. They are Expo Router paths of the mobile app.</summary>
public static class DeepLinks
{
    public static string Consultation(Guid bookingId) => $"/consultations/{bookingId}";

    public static string Payment(Guid paymentId) => $"/payments/{paymentId}";

    public static string ShopOrder(Guid orderId) => $"/shop/orders/{orderId}";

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
