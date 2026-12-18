using JyotishKalash.Domain.Admins;
using JyotishKalash.Domain.Astrologers;
using JyotishKalash.Domain.Astrology;
using JyotishKalash.Domain.Auditing;
using JyotishKalash.Domain.Auth;
using JyotishKalash.Domain.Consultations;
using JyotishKalash.Domain.Notifications;
using JyotishKalash.Domain.Payments;
using JyotishKalash.Domain.Places;
using JyotishKalash.Domain.Settings;
using JyotishKalash.Domain.Poojas;
using JyotishKalash.Domain.Shop;
using JyotishKalash.Domain.Users;
using Microsoft.EntityFrameworkCore;

namespace JyotishKalash.Application.Common;

/// <summary>Database access for application services. Implemented by the Infrastructure DbContext.</summary>
public interface IAppDbContext
{
    DbSet<User> Users { get; }

    DbSet<BirthProfile> BirthProfiles { get; }

    DbSet<Address> Addresses { get; }

    DbSet<WishlistItem> WishlistItems { get; }

    DbSet<Astrologer> Astrologers { get; }

    DbSet<AdminUser> AdminUsers { get; }

    DbSet<RefreshToken> RefreshTokens { get; }

    DbSet<AuditLog> AuditLogs { get; }

    DbSet<Place> Places { get; }

    DbSet<AppSettings> AppSettings { get; }

    DbSet<Chart> Charts { get; }

    DbSet<MatchReport> MatchReports { get; }

    DbSet<PanchangCache> PanchangCache { get; }

    DbSet<TransitTableCache> TransitTables { get; }

    DbSet<SkySnapshotCache> SkySnapshots { get; }

    DbSet<Horoscope> Horoscopes { get; }

    DbSet<HoroscopeVersion> HoroscopeVersions { get; }

    DbSet<ConsultationType> ConsultationTypes { get; }

    DbSet<AvailabilityRule> AvailabilityRules { get; }

    DbSet<BlockedPeriod> BlockedPeriods { get; }

    DbSet<BookingSettings> BookingSettings { get; }

    DbSet<ConsultationBooking> ConsultationBookings { get; }

    DbSet<Payment> Payments { get; }

    DbSet<Refund> Refunds { get; }

    DbSet<WebhookEvent> WebhookEvents { get; }

    DbSet<InvoiceSequence> InvoiceSequences { get; }

    DbSet<DeviceToken> DeviceTokens { get; }

    DbSet<Notification> Notifications { get; }

    DbSet<NotificationPreference> NotificationPreferences { get; }

    DbSet<Announcement> Announcements { get; }

    DbSet<ShopCategory> ShopCategories { get; }

    DbSet<ShopProduct> ShopProducts { get; }

    DbSet<ShopProductImage> ShopProductImages { get; }

    DbSet<ShopCartItem> ShopCartItems { get; }

    DbSet<ShopOrder> ShopOrders { get; }

    DbSet<ShopOrderItem> ShopOrderItems { get; }

    DbSet<Pooja> Poojas { get; }

    DbSet<PoojaPlace> PoojaPlaces { get; }

    DbSet<PoojaBooking> PoojaBookings { get; }

    DbSet<PoojaBookingPayment> PoojaBookingPayments { get; }

    Task<int> SaveChangesAsync(CancellationToken cancellationToken = default);

    /// <summary>Forgets every tracked entity, e.g. after a concurrency conflict, so the next query reads fresh rows.</summary>
    void ClearChangeTracker();
}
