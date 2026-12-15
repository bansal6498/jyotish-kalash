using JyotishKalash.Domain.Common;

namespace JyotishKalash.Domain.Settings;

/// <summary>App-wide settings edited by the owner in the admin panel. There is at most one row.</summary>
public sealed class AppSettings : Entity
{
    public string? SupportPhone { get; set; }

    public string? SupportEmail { get; set; }

    /// <summary>WhatsApp number for support chats (E.164), if different from <see cref="SupportPhone"/>.</summary>
    public string? SupportWhatsApp { get; set; }

    public string? PlayStoreUrl { get; set; }

    public string? WebsiteUrl { get; set; }

    public string? PrivacyPolicyUrl { get; set; }

    public string? TermsUrl { get; set; }

    /// <summary>When true the app shows the maintenance message instead of its screens.</summary>
    public bool MaintenanceEnabled { get; set; }

    public string? MaintenanceMessageEn { get; set; }

    public string? MaintenanceMessageHi { get; set; }

    /// <summary>Lowest app version allowed to run (e.g. 1.2.0); older versions must update.</summary>
    public string? MinAppVersion { get; set; }

    /// <summary>Seller's legal name printed on payment receipts.</summary>
    public string? InvoiceLegalName { get; set; }

    /// <summary>Seller's address printed on payment receipts.</summary>
    public string? InvoiceAddress { get; set; }

    /// <summary>GSTIN printed on payment receipts, if registered.</summary>
    public string? Gstin { get; set; }

    /// <summary>Shop shipping charge per order. Placeholder until the owner confirms it.</summary>
    public long ShopShippingPaise { get; set; } = 99_00;

    /// <summary>Orders whose subtotal reaches this ship free. Placeholder until the owner confirms it.</summary>
    public long ShopFreeShippingFromPaise { get; set; } = 999_00;
}
