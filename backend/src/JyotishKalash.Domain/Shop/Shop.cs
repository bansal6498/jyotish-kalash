using JyotishKalash.Domain.Common;

namespace JyotishKalash.Domain.Shop;

/// <summary>A shop category, e.g. Gemstones. Text is in English and Hindi.</summary>
public sealed class ShopCategory : Entity
{
    public Guid AstrologerId { get; set; }

    public required string NameEn { get; set; }

    public required string NameHi { get; set; }

    /// <summary>Lowercase URL-safe key, unique per astrologer, e.g. <c>gemstones</c>.</summary>
    public required string Slug { get; set; }

    public string? ImageUrl { get; set; }

    public int SortOrder { get; set; }

    public bool IsActive { get; set; } = true;
}

/// <summary>
/// A product. <see cref="PricePaise"/> is the selling price <b>including GST</b>; the tax is worked back out of it at
/// <see cref="GstRatePercent"/>. <see cref="Stock"/> is a concurrency token so a sale and an admin edit never overwrite
/// each other.
/// </summary>
public sealed class ShopProduct : Entity
{
    public Guid AstrologerId { get; set; }

    public Guid CategoryId { get; set; }

    public required string NameEn { get; set; }

    public required string NameHi { get; set; }

    public string? DescriptionEn { get; set; }

    public string? DescriptionHi { get; set; }

    public string? BenefitsEn { get; set; }

    public string? BenefitsHi { get; set; }

    public required string Sku { get; set; }

    /// <summary>Selling price, GST included.</summary>
    public long PricePaise { get; set; }

    /// <summary>List price shown struck through; at least <see cref="PricePaise"/>.</summary>
    public long MrpPaise { get; set; }

    /// <summary>GST rate in percent, e.g. 3 or 5. Set per product by the admin.</summary>
    public decimal GstRatePercent { get; set; }

    public string? HsnCode { get; set; }

    /// <summary>Units on hand. Reduced only when a payment is captured.</summary>
    public int Stock { get; set; }

    public int WeightGrams { get; set; }

    public bool IsCertified { get; set; }

    public string? CertificateInfo { get; set; }

    /// <summary>Shown on the shop home.</summary>
    public bool IsFeatured { get; set; }

    public bool IsActive { get; set; } = true;

    public int SortOrder { get; set; }

    public List<ShopProductImage> Images { get; } = [];
}

public sealed class ShopProductImage : Entity
{
    public Guid ProductId { get; set; }

    public required string Url { get; set; }

    public int SortOrder { get; set; }
}

/// <summary>One line of a user's server-side cart. One row per (user, product).</summary>
public sealed class ShopCartItem : Entity
{
    public Guid UserId { get; set; }

    public Guid ProductId { get; set; }

    public int Quantity { get; set; }
}

/// <summary>
/// <see cref="PendingPayment"/> → <see cref="Paid"/> → <see cref="Packed"/> → <see cref="Shipped"/> →
/// <see cref="Delivered"/>. <see cref="Expired"/> when unpaid for 30 minutes; <see cref="Cancelled"/> by the user (before
/// packing) or the admin; <see cref="Refunded"/> once a paid order's refund was asked of Razorpay.
/// </summary>
public enum ShopOrderStatus
{
    PendingPayment,
    Paid,
    Packed,
    Shipped,
    Delivered,
    Expired,
    Cancelled,
    Refunded,
}

/// <summary>An order. Prices, tax and shipping are copied from the server's calculation when it is placed.</summary>
public sealed class ShopOrder : Entity
{
    public Guid AstrologerId { get; set; }

    /// <summary>Short reference shown to the user, e.g. <c>S-7K3M9Q</c>.</summary>
    public required string OrderNumber { get; set; }

    public Guid UserId { get; set; }

    /// <summary>The delivery address as it was at checkout (JSON). Cleared when the account is deleted.</summary>
    public required string AddressSnapshotJson { get; set; }

    /// <summary>Sum of line totals, GST included.</summary>
    public long SubtotalPaise { get; set; }

    public long ShippingPaise { get; set; }

    /// <summary>GST contained in <see cref="SubtotalPaise"/> (prices are GST-inclusive).</summary>
    public long TaxPaise { get; set; }

    /// <summary>What the user pays: subtotal + shipping.</summary>
    public long TotalPaise { get; set; }

    public ShopOrderStatus Status { get; set; } = ShopOrderStatus.PendingPayment;

    /// <summary>The captured payment.</summary>
    public Guid? PaymentId { get; set; }

    /// <summary>Copied from the captured payment's receipt number.</summary>
    public string? InvoiceNumber { get; set; }

    public string? Courier { get; set; }

    public string? TrackingNumber { get; set; }

    /// <summary>Note from the user at checkout.</summary>
    public string? Notes { get; set; }

    public string? CancelReason { get; set; }

    /// <summary>Unpaid orders lapse at this time.</summary>
    public DateTimeOffset ExpiresAt { get; set; }

    public DateTimeOffset? PaidAt { get; set; }

    public DateTimeOffset? PackedAt { get; set; }

    public DateTimeOffset? ShippedAt { get; set; }

    public DateTimeOffset? DeliveredAt { get; set; }

    public DateTimeOffset? CancelledAt { get; set; }

    /// <summary>Optimistic concurrency between the user, the admin, the expiry job and payment capture.</summary>
    public byte[] RowVersion { get; set; } = [];

    public List<ShopOrderItem> Items { get; } = [];

    /// <summary>The user may cancel (with a full refund if paid) until the order is packed.</summary>
    public bool UserCanCancel => Status is ShopOrderStatus.PendingPayment or ShopOrderStatus.Paid;
}

public sealed class ShopOrderItem : Entity
{
    public Guid OrderId { get; set; }

    public Guid ProductId { get; set; }

    public required string NameEnSnapshot { get; set; }

    public required string NameHiSnapshot { get; set; }

    public required string SkuSnapshot { get; set; }

    public string? HsnCodeSnapshot { get; set; }

    /// <summary>Unit price, GST included.</summary>
    public long PricePaise { get; set; }

    public int Quantity { get; set; }

    public decimal GstRatePercent { get; set; }

    /// <summary>GST contained in this line (price × quantity).</summary>
    public long TaxPaise { get; set; }
}
