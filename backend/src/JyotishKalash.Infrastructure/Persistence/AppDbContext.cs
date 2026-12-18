using JyotishKalash.Application.Common;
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

namespace JyotishKalash.Infrastructure.Persistence;

public sealed class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options), IAppDbContext
{
    public DbSet<User> Users => Set<User>();

    public DbSet<BirthProfile> BirthProfiles => Set<BirthProfile>();

    public DbSet<Address> Addresses => Set<Address>();

    public DbSet<WishlistItem> WishlistItems => Set<WishlistItem>();

    public DbSet<Astrologer> Astrologers => Set<Astrologer>();

    public DbSet<AdminUser> AdminUsers => Set<AdminUser>();

    public DbSet<RefreshToken> RefreshTokens => Set<RefreshToken>();

    public DbSet<AuditLog> AuditLogs => Set<AuditLog>();

    public DbSet<Place> Places => Set<Place>();

    public DbSet<AppSettings> AppSettings => Set<AppSettings>();

    public DbSet<Chart> Charts => Set<Chart>();

    public DbSet<MatchReport> MatchReports => Set<MatchReport>();

    public DbSet<PanchangCache> PanchangCache => Set<PanchangCache>();

    public DbSet<TransitTableCache> TransitTables => Set<TransitTableCache>();

    public DbSet<SkySnapshotCache> SkySnapshots => Set<SkySnapshotCache>();

    public DbSet<Horoscope> Horoscopes => Set<Horoscope>();

    public DbSet<HoroscopeVersion> HoroscopeVersions => Set<HoroscopeVersion>();

    public DbSet<ConsultationType> ConsultationTypes => Set<ConsultationType>();

    public DbSet<AvailabilityRule> AvailabilityRules => Set<AvailabilityRule>();

    public DbSet<BlockedPeriod> BlockedPeriods => Set<BlockedPeriod>();

    public DbSet<BookingSettings> BookingSettings => Set<BookingSettings>();

    public DbSet<ConsultationBooking> ConsultationBookings => Set<ConsultationBooking>();

    public DbSet<Payment> Payments => Set<Payment>();

    public DbSet<Refund> Refunds => Set<Refund>();

    public DbSet<WebhookEvent> WebhookEvents => Set<WebhookEvent>();

    public DbSet<InvoiceSequence> InvoiceSequences => Set<InvoiceSequence>();

    public DbSet<DeviceToken> DeviceTokens => Set<DeviceToken>();

    public DbSet<Notification> Notifications => Set<Notification>();

    public DbSet<NotificationPreference> NotificationPreferences => Set<NotificationPreference>();

    public DbSet<Announcement> Announcements => Set<Announcement>();

    public DbSet<ShopCategory> ShopCategories => Set<ShopCategory>();

    public DbSet<ShopProduct> ShopProducts => Set<ShopProduct>();

    public DbSet<ShopProductImage> ShopProductImages => Set<ShopProductImage>();

    public DbSet<ShopCartItem> ShopCartItems => Set<ShopCartItem>();

    public DbSet<ShopOrder> ShopOrders => Set<ShopOrder>();

    public DbSet<ShopOrderItem> ShopOrderItems => Set<ShopOrderItem>();

    public DbSet<Pooja> Poojas => Set<Pooja>();

    public DbSet<PoojaPlace> PoojaPlaces => Set<PoojaPlace>();

    public DbSet<PoojaBooking> PoojaBookings => Set<PoojaBooking>();

    public DbSet<PoojaBookingPayment> PoojaBookingPayments => Set<PoojaBookingPayment>();

    public void ClearChangeTracker() => ChangeTracker.Clear();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        ArgumentNullException.ThrowIfNull(modelBuilder);
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(AppDbContext).Assembly);
    }

    protected override void ConfigureConventions(ModelConfigurationBuilder configurationBuilder)
    {
        ArgumentNullException.ThrowIfNull(configurationBuilder);

        // Enums are stored as readable strings.
        configurationBuilder.Properties<Enum>().HaveConversion<string>().HaveMaxLength(20);
    }
}
