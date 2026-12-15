using System.Text.RegularExpressions;
using FluentValidation;
using JyotishKalash.Application.Common;
using JyotishKalash.Domain.Auditing;
using JyotishKalash.Domain.Settings;
using Microsoft.EntityFrameworkCore;

namespace JyotishKalash.Application.Settings;

/// <summary>App settings as edited by the owner.</summary>
/// <param name="SupportPhone">Support phone in E.164 (Indian mobile or landline), shown in the app's Help screen.</param>
/// <param name="SupportEmail">Support email.</param>
/// <param name="SupportWhatsApp">WhatsApp number in E.164, if different from the support phone.</param>
/// <param name="PlayStoreUrl">Play Store listing (used by the forced-update screen).</param>
/// <param name="WebsiteUrl">Website.</param>
/// <param name="PrivacyPolicyUrl">Privacy policy page.</param>
/// <param name="TermsUrl">Terms of service page.</param>
/// <param name="MaintenanceEnabled">When true the app shows the maintenance message.</param>
/// <param name="MaintenanceMessageEn">Maintenance message (English).</param>
/// <param name="MaintenanceMessageHi">Maintenance message (Hindi).</param>
/// <param name="MinAppVersion">Lowest app version allowed (e.g. 1.2.0); older apps must update.</param>
/// <param name="InvoiceLegalName">Seller's legal name on payment receipts.</param>
/// <param name="InvoiceAddress">Seller's address on payment receipts.</param>
/// <param name="Gstin">GSTIN on payment receipts (15 characters), if registered.</param>
/// <param name="ShopShippingPaise">Shop shipping charge per order in paise. Omit to keep the current value.</param>
/// <param name="ShopFreeShippingFromPaise">Shop subtotal (paise) from which shipping is free. Omit to keep the current value.</param>
public sealed record AppSettingsDto(
    string? SupportPhone,
    string? SupportEmail,
    string? SupportWhatsApp,
    string? PlayStoreUrl,
    string? WebsiteUrl,
    string? PrivacyPolicyUrl,
    string? TermsUrl,
    bool MaintenanceEnabled,
    string? MaintenanceMessageEn,
    string? MaintenanceMessageHi,
    string? MinAppVersion,
    string? InvoiceLegalName = null,
    string? InvoiceAddress = null,
    string? Gstin = null,
    long? ShopShippingPaise = null,
    long? ShopFreeShippingFromPaise = null);

/// <summary>Public configuration for the mobile app (<c>GET /app-config</c>, no token needed).</summary>
/// <param name="Support">How users reach support.</param>
/// <param name="Links">Store and policy links.</param>
/// <param name="Maintenance">Maintenance mode.</param>
/// <param name="MinAppVersion">Lowest app version allowed; null = no forced update.</param>
public sealed record AppConfigDto(SupportContactDto Support, AppLinksDto Links, MaintenanceDto Maintenance, string? MinAppVersion);

/// <param name="Phone">E.164 phone.</param>
/// <param name="Email">Email.</param>
/// <param name="WhatsApp">WhatsApp number in E.164.</param>
public sealed record SupportContactDto(string? Phone, string? Email, string? WhatsApp);

/// <param name="PlayStore">Play Store listing.</param>
/// <param name="Website">Website.</param>
/// <param name="PrivacyPolicy">Privacy policy.</param>
/// <param name="Terms">Terms of service.</param>
public sealed record AppLinksDto(string? PlayStore, string? Website, string? PrivacyPolicy, string? Terms);

/// <param name="Enabled">True while the app is under maintenance.</param>
/// <param name="MessageEn">Message (English).</param>
/// <param name="MessageHi">Message (Hindi).</param>
public sealed record MaintenanceDto(bool Enabled, string? MessageEn, string? MessageHi);

public sealed partial class AppSettingsDtoValidator : AbstractValidator<AppSettingsDto>
{
    public AppSettingsDtoValidator()
    {
        RuleFor(x => x.SupportPhone).Must(BeSupportPhone).WithMessage("Enter a 10-digit Indian phone number.");
        RuleFor(x => x.SupportWhatsApp).Must(p => string.IsNullOrWhiteSpace(p) || PhoneNumbers.NormaliseIndianMobile(p) is not null)
            .WithMessage("Enter a 10-digit Indian mobile number.");
        RuleFor(x => x.SupportEmail).MaximumLength(256).EmailAddress().When(x => !string.IsNullOrWhiteSpace(x.SupportEmail));
        RuleFor(x => x.PlayStoreUrl).Must(BeHttpsUrl).WithMessage("Enter a full https:// link.");
        RuleFor(x => x.WebsiteUrl).Must(BeHttpsUrl).WithMessage("Enter a full https:// link.");
        RuleFor(x => x.PrivacyPolicyUrl).Must(BeHttpsUrl).WithMessage("Enter a full https:// link.");
        RuleFor(x => x.TermsUrl).Must(BeHttpsUrl).WithMessage("Enter a full https:// link.");
        RuleFor(x => x.MaintenanceMessageEn).MaximumLength(500);
        RuleFor(x => x.MaintenanceMessageHi).MaximumLength(500);
        RuleFor(x => x.MaintenanceMessageEn).NotEmpty().When(x => x.MaintenanceEnabled)
            .WithMessage("A maintenance message is required while maintenance is on.");
        RuleFor(x => x.MaintenanceMessageHi).NotEmpty().When(x => x.MaintenanceEnabled)
            .WithMessage("A maintenance message is required while maintenance is on.");
        RuleFor(x => x.MinAppVersion).Matches(Version()).When(x => !string.IsNullOrWhiteSpace(x.MinAppVersion))
            .WithMessage("Use a version like 1.2.0.");
        RuleFor(x => x.InvoiceLegalName).MaximumLength(200);
        RuleFor(x => x.InvoiceAddress).MaximumLength(500);
        RuleFor(x => x.Gstin).Must(g => string.IsNullOrWhiteSpace(g) || Gstin().IsMatch(g.Trim().ToUpperInvariant()))
            .WithMessage("Enter a 15-character GSTIN like 09ABCDE1234F1Z5.");
        RuleFor(x => x.ShopShippingPaise).InclusiveBetween(0, 10_000_00).When(x => x.ShopShippingPaise is not null);
        RuleFor(x => x.ShopFreeShippingFromPaise).InclusiveBetween(0, 10_00_000_00).When(x => x.ShopFreeShippingFromPaise is not null);
    }

    /// <summary>Indian mobile, or a landline with STD code (10 digits after 0/+91).</summary>
    internal static bool BeSupportPhone(string? value) =>
        string.IsNullOrWhiteSpace(value) || AppSettingsService.NormaliseSupportPhone(value) is not null;

    private static bool BeHttpsUrl(string? value) =>
        string.IsNullOrWhiteSpace(value)
        || (value.Length <= 500 && Uri.TryCreate(value.Trim(), UriKind.Absolute, out var uri) && uri.Scheme == Uri.UriSchemeHttps);

    [GeneratedRegex(@"^\d{1,4}\.\d{1,4}\.\d{1,6}$")]
    private static partial Regex Version();

    [GeneratedRegex(@"^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$")]
    private static partial Regex Gstin();
}

public sealed partial class AppSettingsService(IAppDbContext db, IAuditLogger audit)
{
    public async Task<AppSettingsDto> GetAsync(CancellationToken cancellationToken) =>
        ToDto(await db.AppSettings.AsNoTracking().OrderBy(s => s.CreatedAt).FirstOrDefaultAsync(cancellationToken) ?? new AppSettings());

    public async Task<AppConfigDto> GetAppConfigAsync(CancellationToken cancellationToken)
    {
        var s = await GetAsync(cancellationToken);
        return new AppConfigDto(
            new SupportContactDto(s.SupportPhone, s.SupportEmail, s.SupportWhatsApp),
            new AppLinksDto(s.PlayStoreUrl, s.WebsiteUrl, s.PrivacyPolicyUrl, s.TermsUrl),
            new MaintenanceDto(s.MaintenanceEnabled, s.MaintenanceMessageEn, s.MaintenanceMessageHi),
            s.MinAppVersion);
    }

    public async Task<AppSettingsDto> UpdateAsync(Guid adminId, AppSettingsDto request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);

        var settings = await db.AppSettings.OrderBy(s => s.CreatedAt).FirstOrDefaultAsync(cancellationToken);
        if (settings is null)
        {
            settings = new AppSettings();
            db.AppSettings.Add(settings);
        }

        var before = ToDto(settings);
        settings.SupportPhone = NormaliseSupportPhone(request.SupportPhone);
        settings.SupportEmail = Clean(request.SupportEmail)?.ToLowerInvariant();
        settings.SupportWhatsApp = PhoneNumbers.NormaliseIndianMobile(request.SupportWhatsApp);
        settings.PlayStoreUrl = Clean(request.PlayStoreUrl);
        settings.WebsiteUrl = Clean(request.WebsiteUrl);
        settings.PrivacyPolicyUrl = Clean(request.PrivacyPolicyUrl);
        settings.TermsUrl = Clean(request.TermsUrl);
        settings.MaintenanceEnabled = request.MaintenanceEnabled;
        settings.MaintenanceMessageEn = Clean(request.MaintenanceMessageEn);
        settings.MaintenanceMessageHi = Clean(request.MaintenanceMessageHi);
        settings.MinAppVersion = Clean(request.MinAppVersion);
        settings.InvoiceLegalName = Clean(request.InvoiceLegalName);
        settings.InvoiceAddress = Clean(request.InvoiceAddress);
        settings.Gstin = Clean(request.Gstin)?.ToUpperInvariant();
        settings.ShopShippingPaise = request.ShopShippingPaise ?? settings.ShopShippingPaise;
        settings.ShopFreeShippingFromPaise = request.ShopFreeShippingFromPaise ?? settings.ShopFreeShippingFromPaise;
        var after = ToDto(settings);

        // Support contacts are the business's, not personal data, so the before/after values are kept.
        audit.Record(ActorType.Admin, adminId, "settings.update", nameof(AppSettings), settings.Id.ToString(), new { before, after });
        await db.SaveChangesAsync(cancellationToken);
        return after;
    }

    /// <summary>Normalises a support number to E.164 (+91 and 10 digits): an Indian mobile or a landline with STD code.</summary>
    public static string? NormaliseSupportPhone(string? input)
    {
        if (string.IsNullOrWhiteSpace(input))
        {
            return null;
        }

        var digits = NonDigits().Replace(input, string.Empty);
        if (digits.Length == 12 && digits.StartsWith("91", StringComparison.Ordinal))
        {
            digits = digits[2..];
        }
        else if (digits.Length == 11 && digits[0] == '0')
        {
            digits = digits[1..];
        }

        return digits.Length == 10 && digits[0] != '0' ? "+91" + digits : null;
    }

    private static string? Clean(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();

    private static AppSettingsDto ToDto(AppSettings s) => new(
        s.SupportPhone, s.SupportEmail, s.SupportWhatsApp, s.PlayStoreUrl, s.WebsiteUrl, s.PrivacyPolicyUrl, s.TermsUrl,
        s.MaintenanceEnabled, s.MaintenanceMessageEn, s.MaintenanceMessageHi, s.MinAppVersion,
        s.InvoiceLegalName, s.InvoiceAddress, s.Gstin, s.ShopShippingPaise, s.ShopFreeShippingFromPaise);

    [GeneratedRegex(@"[^\d]")]
    private static partial Regex NonDigits();
}
