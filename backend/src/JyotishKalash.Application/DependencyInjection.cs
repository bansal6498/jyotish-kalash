using FluentValidation;
using JyotishKalash.Application.Admin;
using JyotishKalash.Application.Astrologers;
using JyotishKalash.Application.Astrology;
using JyotishKalash.Application.Auth;
using JyotishKalash.Application.Common;
using JyotishKalash.Application.Consultations;
using JyotishKalash.Application.Horoscopes;
using JyotishKalash.Application.Notifications;
using JyotishKalash.Application.Payments;
using JyotishKalash.Application.Poojas;
using JyotishKalash.Application.Shop;
using JyotishKalash.Application.Places;
using JyotishKalash.Application.Settings;
using JyotishKalash.Application.Uploads;
using JyotishKalash.Application.Users;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace JyotishKalash.Application;

public static class DependencyInjection
{
    public static IServiceCollection AddApplication(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddOptions<AuthOptions>()
            .Bind(configuration.GetSection(AuthOptions.SectionName))
            .Validate(o => o.AccessTokenMinutes is > 0 and <= 60 && o.RefreshTokenDays is > 0 and <= 90, "Invalid Auth token lifetimes.")
            .ValidateOnStart();

        services.AddOptions<AstrologyOptions>()
            .Bind(configuration.GetSection(AstrologyOptions.SectionName))
            .Validate(o => TimeZones.IsIanaId(o.HomeTimeZoneId), "Astrology:HomeTimeZoneId must be an IANA id.")
            .Validate(o => o.TransitTableStart < o.TransitTableEnd, "Astrology:TransitTableStart must be before TransitTableEnd.")
            .ValidateOnStart();

        services.AddOptions<HoroscopeOptions>()
            .Bind(configuration.GetSection(HoroscopeOptions.SectionName))
            .Validate(o => TimeZones.IsIanaId(o.TimeZoneId), "Horoscopes:TimeZoneId must be an IANA id.")
            .Validate(o => o.ReferenceLatitude is >= -90 and <= 90 && o.ReferenceLongitude is >= -180 and <= 180, "Horoscopes:Reference latitude/longitude out of range.")
            .Validate(o => TimeOnly.TryParseExact(o.SnapshotTime, "HH:mm", System.Globalization.CultureInfo.InvariantCulture, System.Globalization.DateTimeStyles.None, out _), "Horoscopes:SnapshotTime must be HH:mm.")
            .Validate(o => o.DailyDaysAhead is >= 1 and <= 14 && o.MonthlyFromDay is >= 1 and <= 28 && o.YearlyFromMonth is >= 1 and <= 12 && o.YearlyFromDay is >= 1 and <= 28, "Horoscopes schedule settings out of range.")
            .Validate(o => TimeOnly.TryParseExact(o.DailyRunTime, "HH:mm", System.Globalization.CultureInfo.InvariantCulture, System.Globalization.DateTimeStyles.None, out _) && o.MaxRewrites is >= 0 and <= 5 && o.RepetitionThreshold is > 0 and <= 1, "Horoscopes writer settings out of range.")
            .ValidateOnStart();

        services.AddOptions<ConsultationOptions>()
            .Bind(configuration.GetSection(ConsultationOptions.SectionName))
            .Validate(o => o.HoldSweepSeconds is >= 5 and <= 600, "Consultations:HoldSweepSeconds must be 5–600.")
            .ValidateOnStart();

        services.AddOptions<ShopOptions>()
            .Bind(configuration.GetSection(ShopOptions.SectionName))
            .Validate(o => o.OrderExpiryMinutes is >= 5 and <= 240 && o.ExpirySweepSeconds is >= 10 and <= 600, "Shop expiry settings out of range.")
            .ValidateOnStart();

        services.AddOptions<PoojaOptions>()
            .Bind(configuration.GetSection(PoojaOptions.SectionName))
            .Validate(o => o.UnpaidExpiryHours is >= 1 and <= 168 && o.ExpirySweepSeconds is >= 10 and <= 3600, "Pooja expiry settings out of range.")
            .Validate(o => o.MinDaysAhead is >= 0 and <= 30 && o.BalanceReminderDaysBefore is >= 0 and <= 14 && o.ReminderFromHour is >= 0 and <= 23, "Pooja schedule settings out of range.")
            .ValidateOnStart();

        services.AddOptions<NotificationOptions>()
            .Bind(configuration.GetSection(NotificationOptions.SectionName))
            .Validate(o => o.ReminderSweepSeconds is >= 10 and <= 600, "Notifications:ReminderSweepSeconds must be 10–600.")
            .Validate(o => o.AdminBaseUrl.Length == 0 || Uri.TryCreate(o.AdminBaseUrl, UriKind.Absolute, out _), "Notifications:AdminBaseUrl must be an absolute URL.")
            .ValidateOnStart();

        services.AddOptions<PaymentOptions>()
            .Bind(configuration.GetSection(PaymentOptions.SectionName))
            .Validate(o => o.KeyId.Length == 0 || o.KeyId.StartsWith("rzp_", StringComparison.Ordinal), "Payments:KeyId must be a Razorpay key id (rzp_…).")
            .Validate(o => (o.KeyId.Length == 0) == (o.KeySecret.Length == 0), "Payments:KeyId and Payments:KeySecret must be set together.")
            .Validate(o => o.ReconcileIntervalMinutes is >= 1 and <= 60 && o.ReconcileAfterMinutes is >= 1 and <= 120 && o.ReconcileWindowHours is >= 1 and <= 168, "Payments reconciliation settings out of range.")
            .Validate(o => o.InvoicePrefix.Length is >= 1 and <= 8, "Payments:InvoicePrefix must be 1–8 characters.")
            .ValidateOnStart();

        services.AddValidatorsFromAssemblyContaining<RefreshTokenService>(includeInternalTypes: false);

        services.AddScoped<IAuditLogger, AuditLogger>();
        services.AddScoped<RefreshTokenService>();
        services.AddScoped<UserAuthService>();
        services.AddScoped<AdminAuthService>();
        services.AddScoped<MeService>();
        services.AddScoped<AccountDeletionService>();
        services.AddScoped<BirthProfileService>();
        services.AddScoped<AddressService>();
        services.AddScoped<WishlistService>();
        services.AddScoped<PlaceSearchService>();
        services.AddScoped<AdminUsersService>();
        services.AddScoped<AdminAccountsService>();
        services.AddScoped<AdminAstrologerService>();
        services.AddScoped<AppSettingsService>();
        services.AddScoped<AuditLogService>();
        services.AddScoped<UploadService>();
        services.AddScoped<KundliService>();
        services.AddScoped<MatchingService>();
        services.AddScoped<PanchangService>();
        services.AddSingleton<PanchangMissGate>();
        services.AddScoped<TransitService>();
        services.AddScoped<HoroscopeService>();
        services.AddScoped<SkyDataService>();
        services.AddScoped<FactSheetService>();
        services.AddScoped<HoroscopeWriter>();
        services.AddScoped<HoroscopeGenerationService>();
        services.AddScoped<ConsultationScheduler>();
        services.AddScoped<ConsultationService>();
        services.AddScoped<AdminConsultationService>();
        services.AddScoped<IPaymentPurposeHandler, ConsultationPaymentHandler>();
        services.AddScoped<IPaymentPurposeHandler, ShopOrderPaymentHandler>();
        services.AddScoped<ShopService>();
        services.AddScoped<ShopOrderService>();
        services.AddScoped<AdminShopService>();
        services.AddScoped<IPaymentPurposeHandler, PoojaBookingPaymentHandler>();
        services.AddScoped<PoojaService>();
        services.AddScoped<AdminPoojaService>();
        services.AddScoped<RefundService>();
        services.AddScoped<PaymentService>();
        services.AddScoped<AdminPaymentService>();
        services.AddScoped<INotificationService, NotificationService>();
        services.AddScoped<INotificationEvents, NotificationEvents>();
        services.AddScoped<MyNotificationService>();
        services.AddScoped<AnnouncementService>();
        services.AddScoped<ReminderService>();
        return services;
    }
}
