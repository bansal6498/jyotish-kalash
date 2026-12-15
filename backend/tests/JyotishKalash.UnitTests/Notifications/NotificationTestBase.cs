using JyotishKalash.Application.Astrology;
using JyotishKalash.Application.Consultations;
using JyotishKalash.Application.Notifications;
using JyotishKalash.Domain.Admins;
using JyotishKalash.Domain.Astrologers;
using JyotishKalash.Domain.Common;
using JyotishKalash.Domain.Consultations;
using JyotishKalash.Domain.Notifications;
using JyotishKalash.Domain.Users;
using JyotishKalash.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Microsoft.Extensions.Time.Testing;

namespace JyotishKalash.UnitTests.Notifications;

/// <summary>An in-memory database with one astrologer, one consultation type and helpers to add users, devices and bookings.</summary>
public abstract class NotificationTestBase
{
    protected static readonly TimeSpan Ist = TimeSpan.FromMinutes(330);

    // Monday 2026-12-07 06:00 IST.
    protected static readonly DateTimeOffset Now = new(2026, 12, 7, 6, 0, 0, Ist);

    // Protected fields keep the derived test classes short (xUnit builds one instance per test).
#pragma warning disable CA1051
    protected readonly CancellationToken Ct = TestContext.Current.CancellationToken;
    internal readonly FakeTimeProvider Clock = new(Now);
    internal readonly AppDbContext Db;
    internal readonly FakePushSender Push = new();
    internal readonly FakeEmailSender Email = new();
    protected readonly Guid AstrologerId;
    protected readonly Guid TypeId;
#pragma warning restore CA1051

    protected NotificationTestBase()
    {
        Db = TestDb.Create(Clock);
        var astrologer = new Astrologer { DisplayNameEn = "Pt. Sharma", DisplayNameHi = "पं. शर्मा" };
        Db.Astrologers.Add(astrologer);
        AstrologerId = astrologer.Id;
        var type = new ConsultationType
        {
            AstrologerId = AstrologerId, NameEn = "Video consultation", NameHi = "वीडियो परामर्श",
            DurationMinutes = 30, Mode = ConsultationMode.Video, PricePaise = 2100_00,
        };
        Db.ConsultationTypes.Add(type);
        TypeId = type.Id;
        Db.SaveChanges();
    }

    internal ConsultationScheduler Scheduler() => new(Db, Clock, Options.Create(new AstrologyOptions()));

    internal NotificationService Notifications() => new(Db, Push, Clock, NullLogger<NotificationService>.Instance);

    internal MyNotificationService My() => new(Db, Clock, Scheduler());

    internal NotificationEvents Events() => new(Db, Notifications(), Email, Scheduler(),
        Options.Create(new NotificationOptions { AdminBaseUrl = "https://admin.example.test/" }), NullLogger<NotificationEvents>.Instance);

    protected Guid AddUser(string phone, PreferredLanguage language = PreferredLanguage.En, string? name = null)
    {
        var user = new User { PhoneNumber = phone, FirebaseUid = "uid" + phone, PreferredLanguage = language, Name = name };
        Db.Users.Add(user);
        Db.SaveChanges();
        return user.Id;
    }

    protected void AddDevice(Guid userId, string token, PreferredLanguage language = PreferredLanguage.En)
    {
        Db.DeviceTokens.Add(new DeviceToken { UserId = userId, Token = token, Language = language, Platform = DevicePlatform.Android, LastSeenAt = Now });
        Db.SaveChanges();
    }

    protected Guid AddBooking(Guid userId, DateTimeOffset start, BookingStatus status = BookingStatus.Confirmed, DateTimeOffset? confirmedAt = null, string? meetLink = null)
    {
        var booking = new ConsultationBooking
        {
            BookingNumber = "C-" + Guid.NewGuid().ToString("N")[..6].ToUpperInvariant(),
            UserId = userId, AstrologerId = AstrologerId, ConsultationTypeId = TypeId,
            StartAt = start, EndAt = start.AddMinutes(30), Mode = ConsultationMode.Video, PricePaise = 2100_00,
            Status = status, ConfirmedAt = confirmedAt ?? Now.AddDays(-3), MeetLink = meetLink,
        };
        Db.ConsultationBookings.Add(booking);
        Db.SaveChanges();
        return booking.Id;
    }

    protected Task<List<Notification>> StoredAsync(Guid userId) =>
        Db.Notifications.AsNoTracking().Where(n => n.UserId == userId).OrderBy(n => n.SentAt).ToListAsync(Ct);

    protected static NotifyTemplate Template(NotificationCategory category = NotificationCategory.Consultation) => new(
        NotificationType.BookingConfirmed, category, new NotificationContent("Title", "शीर्षक", "Body", "विवरण"), DeepLinks.To("/consultations/1"));
}
