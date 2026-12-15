using System.Text.RegularExpressions;
using FluentValidation;
using JyotishKalash.Application.Common;
using JyotishKalash.Application.Payments;
using JyotishKalash.Domain.Shop;

namespace JyotishKalash.Application.Shop;

// ---------- Catalogue (public) ----------

/// <param name="Id">Category id.</param>
/// <param name="NameEn">Name (English).</param>
/// <param name="NameHi">Name (Hindi).</param>
/// <param name="Slug">URL key, e.g. <c>gemstones</c>.</param>
/// <param name="ImageUrl">Image, if any.</param>
public sealed record ShopCategoryDto(Guid Id, string NameEn, string NameHi, string Slug, string? ImageUrl);

/// <param name="Id">Product id.</param>
/// <param name="CategoryId">Category id.</param>
/// <param name="NameEn">Name (English).</param>
/// <param name="NameHi">Name (Hindi).</param>
/// <param name="PricePaise">Price in paise, GST included.</param>
/// <param name="MrpPaise">List price in paise (shown struck through when higher than the price).</param>
/// <param name="ImageUrl">First image, if any.</param>
/// <param name="InStock">False when sold out.</param>
/// <param name="IsCertified">Comes with a lab certificate.</param>
/// <param name="IsFeatured">Shown on the shop home.</param>
public sealed record ShopProductListItemDto(
    Guid Id, Guid CategoryId, string NameEn, string NameHi, long PricePaise, long MrpPaise, string? ImageUrl, bool InStock, bool IsCertified, bool IsFeatured);

/// <param name="Id">Product id.</param>
/// <param name="CategoryId">Category id.</param>
/// <param name="NameEn">Name (English).</param>
/// <param name="NameHi">Name (Hindi).</param>
/// <param name="DescriptionEn">Description (English).</param>
/// <param name="DescriptionHi">Description (Hindi).</param>
/// <param name="BenefitsEn">Benefits (English).</param>
/// <param name="BenefitsHi">Benefits (Hindi).</param>
/// <param name="Sku">Stock code.</param>
/// <param name="PricePaise">Price in paise, GST included.</param>
/// <param name="MrpPaise">List price in paise.</param>
/// <param name="GstRatePercent">GST rate included in the price.</param>
/// <param name="AvailableQuantity">Most that can be ordered now (stock, capped at 10); 0 when sold out.</param>
/// <param name="WeightGrams">Weight in grams.</param>
/// <param name="IsCertified">Comes with a lab certificate.</param>
/// <param name="CertificateInfo">Certificate details.</param>
/// <param name="Images">Image URLs in display order.</param>
public sealed record ShopProductDto(
    Guid Id, Guid CategoryId, string NameEn, string NameHi, string? DescriptionEn, string? DescriptionHi, string? BenefitsEn, string? BenefitsHi,
    string Sku, long PricePaise, long MrpPaise, decimal GstRatePercent, int AvailableQuantity, int WeightGrams, bool IsCertified,
    string? CertificateInfo, IReadOnlyList<string> Images);

/// <summary>Product search (<c>?category=&amp;q=&amp;featured=&amp;page=&amp;pageSize=</c>).</summary>
public sealed record ShopProductsQuery
{
    /// <summary>Category slug or id.</summary>
    /// <example>gemstones</example>
    public string? Category { get; init; }

    /// <summary>Text to find in the English or Hindi name or the SKU.</summary>
    /// <example>rudraksha</example>
    public string? Q { get; init; }

    /// <summary>Only featured products.</summary>
    public bool? Featured { get; init; }

    /// <example>1</example>
    public int Page { get; init; } = 1;

    /// <example>20</example>
    public int PageSize { get; init; } = 20;
}

public sealed class ShopProductsQueryValidator : AbstractValidator<ShopProductsQuery>
{
    public ShopProductsQueryValidator()
    {
        RuleFor(x => x.Category).MaximumLength(60);
        RuleFor(x => x.Q).MaximumLength(100);
        RuleFor(x => x.Page).GreaterThanOrEqualTo(1);
        RuleFor(x => x.PageSize).InclusiveBetween(1, PageRequest.MaxPageSize);
    }
}

// ---------- Cart ----------

/// <param name="ProductId">Product id.</param>
/// <param name="NameEn">Name (English).</param>
/// <param name="NameHi">Name (Hindi).</param>
/// <param name="ImageUrl">First image.</param>
/// <param name="UnitPricePaise">Current price in paise, GST included.</param>
/// <param name="Quantity">Quantity in the cart.</param>
/// <param name="LineTotalPaise">Unit price × quantity.</param>
/// <param name="AvailableQuantity">Most that can be ordered now; less than <paramref name="Quantity"/> means the line must be reduced.</param>
/// <param name="IsAvailable">False when the product was withdrawn or is sold out.</param>
public sealed record CartLineDto(
    Guid ProductId, string NameEn, string NameHi, string? ImageUrl, long UnitPricePaise, int Quantity, long LineTotalPaise, int AvailableQuantity, bool IsAvailable);

/// <param name="Items">Lines, oldest first.</param>
/// <param name="SubtotalPaise">Sum of available lines, GST included.</param>
/// <param name="ShippingPaise">Shipping for this subtotal.</param>
/// <param name="TaxPaise">GST contained in the subtotal.</param>
/// <param name="TotalPaise">Subtotal + shipping.</param>
/// <param name="FreeShippingFromPaise">Subtotal from which shipping is free.</param>
/// <param name="CanCheckout">True when every line is available in the quantity asked.</param>
public sealed record CartDto(
    IReadOnlyList<CartLineDto> Items, long SubtotalPaise, long ShippingPaise, long TaxPaise, long TotalPaise, long FreeShippingFromPaise, bool CanCheckout);

/// <param name="ProductId">Product to add.</param>
/// <param name="Quantity">How many to add (added to what is already in the cart).</param>
public sealed record AddCartItemRequest(Guid ProductId, int Quantity = 1);

/// <param name="Quantity">New quantity.</param>
public sealed record UpdateCartItemRequest(int Quantity);

public sealed class AddCartItemRequestValidator : AbstractValidator<AddCartItemRequest>
{
    public AddCartItemRequestValidator()
    {
        RuleFor(x => x.ProductId).NotEmpty();
        RuleFor(x => x.Quantity).InclusiveBetween(1, ShopRules.MaxQuantityPerLine);
    }
}

public sealed class UpdateCartItemRequestValidator : AbstractValidator<UpdateCartItemRequest>
{
    public UpdateCartItemRequestValidator() => RuleFor(x => x.Quantity).InclusiveBetween(1, ShopRules.MaxQuantityPerLine);
}

// ---------- Orders ----------

/// <param name="AddressId">One of my saved addresses.</param>
/// <param name="Notes">Optional note for the seller.</param>
public sealed record CreateShopOrderRequest(Guid AddressId, string? Notes = null);

public sealed class CreateShopOrderRequestValidator : AbstractValidator<CreateShopOrderRequest>
{
    public CreateShopOrderRequestValidator()
    {
        RuleFor(x => x.AddressId).NotEmpty();
        RuleFor(x => x.Notes).MaximumLength(500);
    }
}

/// <param name="Reason">Optional reason.</param>
public sealed record CancelShopOrderRequest(string? Reason = null);

public sealed class CancelShopOrderRequestValidator : AbstractValidator<CancelShopOrderRequest>
{
    public CancelShopOrderRequestValidator() => RuleFor(x => x.Reason).MaximumLength(500);
}

/// <summary>The delivery address as it was at checkout.</summary>
public sealed record AddressSnapshot(string Name, string Phone, string Line1, string? Line2, string City, string State, string Pincode, string? Landmark);

/// <param name="ProductId">Product id.</param>
/// <param name="NameEn">Name at the time of the order (English).</param>
/// <param name="NameHi">Name at the time of the order (Hindi).</param>
/// <param name="Sku">SKU at the time of the order.</param>
/// <param name="ImageUrl">Current first image, if the product still has one.</param>
/// <param name="UnitPricePaise">Unit price paid, GST included.</param>
/// <param name="Quantity">Quantity.</param>
/// <param name="LineTotalPaise">Unit price × quantity.</param>
/// <param name="GstRatePercent">GST rate.</param>
/// <param name="TaxPaise">GST contained in the line.</param>
public sealed record ShopOrderItemDto(
    Guid ProductId, string NameEn, string NameHi, string Sku, string? ImageUrl, long UnitPricePaise, int Quantity, long LineTotalPaise, decimal GstRatePercent, long TaxPaise);

/// <param name="Status">Step reached.</param>
/// <param name="At">When (UTC).</param>
public sealed record ShopOrderStepDto(ShopOrderStatus Status, DateTimeOffset At);

/// <param name="Id">Order id (also the payment purpose id).</param>
/// <param name="OrderNumber">Short reference, e.g. S-7K3M9Q.</param>
/// <param name="Status">Current status.</param>
/// <param name="Items">Lines.</param>
/// <param name="SubtotalPaise">Sum of lines, GST included.</param>
/// <param name="ShippingPaise">Shipping.</param>
/// <param name="TaxPaise">GST contained in the subtotal.</param>
/// <param name="TotalPaise">What is paid.</param>
/// <param name="Address">Delivery address.</param>
/// <param name="Notes">Note from the buyer.</param>
/// <param name="Courier">Courier, once shipped.</param>
/// <param name="TrackingNumber">Tracking number, once shipped.</param>
/// <param name="CancelReason">Why it was cancelled.</param>
/// <param name="CanCancel">True while the user can still cancel.</param>
/// <param name="CanPay">True while the order is unpaid and not expired.</param>
/// <param name="ExpiresAt">When an unpaid order lapses.</param>
/// <param name="InvoiceNumber">Invoice number, once paid.</param>
/// <param name="Timeline">Steps reached, oldest first.</param>
/// <param name="Payment">Latest payment, if any.</param>
/// <param name="CreatedAt">Placed at (UTC).</param>
public sealed record ShopOrderDto(
    Guid Id, string OrderNumber, ShopOrderStatus Status, IReadOnlyList<ShopOrderItemDto> Items, long SubtotalPaise, long ShippingPaise, long TaxPaise,
    long TotalPaise, AddressSnapshot? Address, string? Notes, string? Courier, string? TrackingNumber, string? CancelReason, bool CanCancel, bool CanPay,
    DateTimeOffset? ExpiresAt, string? InvoiceNumber, IReadOnlyList<ShopOrderStepDto> Timeline, PurposePaymentDto? Payment, DateTimeOffset CreatedAt);

/// <param name="Id">Order id.</param>
/// <param name="OrderNumber">Short reference.</param>
/// <param name="Status">Current status.</param>
/// <param name="TotalPaise">Total.</param>
/// <param name="ItemCount">Units in the order.</param>
/// <param name="FirstItemNameEn">First line name (English).</param>
/// <param name="FirstItemNameHi">First line name (Hindi).</param>
/// <param name="ImageUrl">First line image.</param>
/// <param name="CreatedAt">Placed at (UTC).</param>
public sealed record ShopOrderListItemDto(
    Guid Id, string OrderNumber, ShopOrderStatus Status, long TotalPaise, int ItemCount, string FirstItemNameEn, string FirstItemNameHi, string? ImageUrl, DateTimeOffset CreatedAt);

public sealed class PageRequestValidator : AbstractValidator<PageRequest>
{
    public PageRequestValidator()
    {
        RuleFor(x => x.Page).GreaterThanOrEqualTo(1);
        RuleFor(x => x.PageSize).InclusiveBetween(1, PageRequest.MaxPageSize);
    }
}

// ---------- Admin ----------

/// <param name="Id">Category id.</param>
/// <param name="NameEn">Name (English).</param>
/// <param name="NameHi">Name (Hindi).</param>
/// <param name="Slug">URL key.</param>
/// <param name="ImageUrl">Image.</param>
/// <param name="SortOrder">Display order.</param>
/// <param name="IsActive">Shown in the app.</param>
/// <param name="ProductCount">Products in the category.</param>
public sealed record AdminShopCategoryDto(Guid Id, string NameEn, string NameHi, string Slug, string? ImageUrl, int SortOrder, bool IsActive, int ProductCount);

/// <param name="NameEn">Name (English).</param>
/// <param name="NameHi">Name (Hindi).</param>
/// <param name="Slug">URL key: lowercase letters, digits and hyphens.</param>
/// <param name="ImageUrl">Image URL from an upload.</param>
/// <param name="IsActive">Shown in the app.</param>
public sealed record SaveShopCategoryRequest(string NameEn, string NameHi, string Slug, string? ImageUrl = null, bool IsActive = true);

public sealed partial class SaveShopCategoryRequestValidator : AbstractValidator<SaveShopCategoryRequest>
{
    public SaveShopCategoryRequestValidator()
    {
        RuleFor(x => x.NameEn).NotEmpty().MaximumLength(100);
        RuleFor(x => x.NameHi).NotEmpty().MaximumLength(100);
        RuleFor(x => x.Slug).NotEmpty().MaximumLength(60).Matches(Slug()).WithMessage("Use lowercase letters, digits and hyphens.");
        RuleFor(x => x.ImageUrl).Must(ShopRules.BeHttpsUrl).WithMessage("Use an uploaded image URL.");
    }

    [GeneratedRegex("^[a-z0-9]+(-[a-z0-9]+)*$")]
    private static partial Regex Slug();
}

/// <param name="Ids">Every id in the new order.</param>
public sealed record ReorderRequest(IReadOnlyList<Guid> Ids);

public sealed class ReorderRequestValidator : AbstractValidator<ReorderRequest>
{
    public ReorderRequestValidator()
    {
        RuleFor(x => x.Ids).NotNull().Must(ids => ids.Count <= 500 && ids.Distinct().Count() == ids.Count).WithMessage("List each id once.");
    }
}

/// <param name="Id">Product id.</param>
/// <param name="CategoryId">Category.</param>
/// <param name="NameEn">Name (English).</param>
/// <param name="NameHi">Name (Hindi).</param>
/// <param name="DescriptionEn">Description (English).</param>
/// <param name="DescriptionHi">Description (Hindi).</param>
/// <param name="BenefitsEn">Benefits (English).</param>
/// <param name="BenefitsHi">Benefits (Hindi).</param>
/// <param name="Sku">SKU.</param>
/// <param name="PricePaise">Price, GST included.</param>
/// <param name="MrpPaise">List price.</param>
/// <param name="GstRatePercent">GST rate.</param>
/// <param name="HsnCode">HSN code.</param>
/// <param name="Stock">Units on hand.</param>
/// <param name="IsLowStock">At or below the low-stock warning level.</param>
/// <param name="WeightGrams">Weight.</param>
/// <param name="IsCertified">Certified.</param>
/// <param name="CertificateInfo">Certificate details.</param>
/// <param name="IsFeatured">On the shop home.</param>
/// <param name="IsActive">Shown in the app.</param>
/// <param name="SortOrder">Display order.</param>
/// <param name="Images">Image URLs in order.</param>
public sealed record AdminShopProductDto(
    Guid Id, Guid CategoryId, string NameEn, string NameHi, string? DescriptionEn, string? DescriptionHi, string? BenefitsEn, string? BenefitsHi,
    string Sku, long PricePaise, long MrpPaise, decimal GstRatePercent, string? HsnCode, int Stock, bool IsLowStock, int WeightGrams, bool IsCertified,
    string? CertificateInfo, bool IsFeatured, bool IsActive, int SortOrder, IReadOnlyList<string> Images);

/// <summary>Product fields. Stock is set only when creating; change it later with a stock adjustment.</summary>
/// <param name="CategoryId">Category.</param>
/// <param name="NameEn">Name (English).</param>
/// <param name="NameHi">Name (Hindi).</param>
/// <param name="DescriptionEn">Description (English).</param>
/// <param name="DescriptionHi">Description (Hindi).</param>
/// <param name="BenefitsEn">Benefits (English).</param>
/// <param name="BenefitsHi">Benefits (Hindi).</param>
/// <param name="Sku">SKU (unique).</param>
/// <param name="PricePaise">Price in paise, GST included.</param>
/// <param name="MrpPaise">List price in paise (at least the price).</param>
/// <param name="GstRatePercent">GST rate, 0–28.</param>
/// <param name="HsnCode">HSN code (4–8 digits).</param>
/// <param name="WeightGrams">Weight in grams.</param>
/// <param name="IsCertified">Certified.</param>
/// <param name="CertificateInfo">Certificate details.</param>
/// <param name="IsFeatured">On the shop home.</param>
/// <param name="IsActive">Shown in the app.</param>
/// <param name="Images">Uploaded image URLs in display order (at most 10).</param>
/// <param name="InitialStock">Units on hand when creating; ignored on update.</param>
public sealed record SaveShopProductRequest(
    Guid CategoryId, string NameEn, string NameHi, string? DescriptionEn, string? DescriptionHi, string? BenefitsEn, string? BenefitsHi,
    string Sku, long PricePaise, long MrpPaise, decimal GstRatePercent, string? HsnCode, int WeightGrams, bool IsCertified, string? CertificateInfo,
    bool IsFeatured, bool IsActive, IReadOnlyList<string>? Images = null, int InitialStock = 0);

public sealed partial class SaveShopProductRequestValidator : AbstractValidator<SaveShopProductRequest>
{
    public SaveShopProductRequestValidator()
    {
        RuleFor(x => x.CategoryId).NotEmpty();
        RuleFor(x => x.NameEn).NotEmpty().MaximumLength(200);
        RuleFor(x => x.NameHi).NotEmpty().MaximumLength(200);
        RuleFor(x => x.DescriptionEn).MaximumLength(4000);
        RuleFor(x => x.DescriptionHi).MaximumLength(4000);
        RuleFor(x => x.BenefitsEn).MaximumLength(4000);
        RuleFor(x => x.BenefitsHi).MaximumLength(4000);
        RuleFor(x => x.Sku).NotEmpty().MaximumLength(40).Matches(Sku()).WithMessage("Use letters, digits and hyphens.");
        RuleFor(x => x.PricePaise).InclusiveBetween(100, 10_00_000_00);
        RuleFor(x => x.MrpPaise).GreaterThanOrEqualTo(x => x.PricePaise).LessThanOrEqualTo(10_00_000_00);
        RuleFor(x => x.GstRatePercent).InclusiveBetween(0, 28).Must(r => decimal.Round(r, 2) == r).WithMessage("At most two decimals.");
        RuleFor(x => x.HsnCode).Matches(Hsn()).When(x => !string.IsNullOrWhiteSpace(x.HsnCode)).WithMessage("4–8 digits.");
        RuleFor(x => x.WeightGrams).InclusiveBetween(0, 100_000);
        RuleFor(x => x.CertificateInfo).MaximumLength(1000);
        RuleFor(x => x.Images).Must(i => i is null || i.Count <= 10).WithMessage("At most 10 images.");
        RuleForEach(x => x.Images).Must(ShopRules.BeHttpsUrl).WithMessage("Use an uploaded image URL.");
        RuleFor(x => x.InitialStock).InclusiveBetween(0, 100_000);
    }

    [GeneratedRegex("^[A-Za-z0-9]+(-[A-Za-z0-9]+)*$")]
    private static partial Regex Sku();

    [GeneratedRegex(@"^\d{4,8}$")]
    private static partial Regex Hsn();
}

/// <param name="Delta">Units to add (positive) or remove (negative).</param>
/// <param name="Reason">Why, e.g. "New lot received" or "Damaged". Audited.</param>
public sealed record AdjustStockRequest(int Delta, string Reason);

public sealed class AdjustStockRequestValidator : AbstractValidator<AdjustStockRequest>
{
    public AdjustStockRequestValidator()
    {
        RuleFor(x => x.Delta).NotEqual(0).InclusiveBetween(-100_000, 100_000);
        RuleFor(x => x.Reason).NotEmpty().MaximumLength(200);
    }
}

/// <summary>Admin product list (<c>?category=&amp;q=&amp;lowStock=&amp;page=&amp;pageSize=</c>).</summary>
public sealed record AdminShopProductsQuery
{
    public Guid? CategoryId { get; init; }

    public string? Q { get; init; }

    /// <summary>Only products at or below the low-stock level.</summary>
    public bool? LowStock { get; init; }

    public int Page { get; init; } = 1;

    public int PageSize { get; init; } = 50;
}

public sealed class AdminShopProductsQueryValidator : AbstractValidator<AdminShopProductsQuery>
{
    public AdminShopProductsQueryValidator()
    {
        RuleFor(x => x.Q).MaximumLength(100);
        RuleFor(x => x.Page).GreaterThanOrEqualTo(1);
        RuleFor(x => x.PageSize).InclusiveBetween(1, PageRequest.MaxPageSize);
    }
}

/// <summary>Admin order list (<c>?status=&amp;q=&amp;page=&amp;pageSize=</c>). Unpaid and expired orders are hidden unless asked for.</summary>
public sealed record AdminShopOrdersQuery
{
    public ShopOrderStatus? Status { get; init; }

    /// <summary>Order number, or the buyer's name or phone.</summary>
    public string? Q { get; init; }

    public int Page { get; init; } = 1;

    public int PageSize { get; init; } = 50;
}

public sealed class AdminShopOrdersQueryValidator : AbstractValidator<AdminShopOrdersQuery>
{
    public AdminShopOrdersQueryValidator()
    {
        RuleFor(x => x.Status).IsInEnum();
        RuleFor(x => x.Q).MaximumLength(100);
        RuleFor(x => x.Page).GreaterThanOrEqualTo(1);
        RuleFor(x => x.PageSize).InclusiveBetween(1, PageRequest.MaxPageSize);
    }
}

/// <param name="Id">Order id.</param>
/// <param name="OrderNumber">Short reference.</param>
/// <param name="Status">Status.</param>
/// <param name="UserId">Buyer id.</param>
/// <param name="UserName">Buyer name.</param>
/// <param name="City">Delivery city.</param>
/// <param name="ItemCount">Units.</param>
/// <param name="TotalPaise">Total.</param>
/// <param name="CreatedAt">Placed at (UTC).</param>
/// <param name="PaidAt">Paid at (UTC).</param>
public sealed record AdminShopOrderListItem(
    Guid Id, string OrderNumber, ShopOrderStatus Status, Guid UserId, string? UserName, string? City, int ItemCount, long TotalPaise, DateTimeOffset CreatedAt, DateTimeOffset? PaidAt);

/// <param name="Order">The order as the buyer sees it.</param>
/// <param name="UserId">Buyer id.</param>
/// <param name="UserName">Buyer name.</param>
/// <param name="UserPhone">Buyer phone.</param>
/// <param name="NextStatuses">Statuses the admin can move it to now.</param>
public sealed record AdminShopOrderDto(ShopOrderDto Order, Guid UserId, string? UserName, string? UserPhone, IReadOnlyList<ShopOrderStatus> NextStatuses);

/// <param name="Status">Packed, Shipped or Delivered.</param>
/// <param name="Courier">Courier name (required when shipping).</param>
/// <param name="TrackingNumber">Tracking number (required when shipping).</param>
public sealed record UpdateShopOrderStatusRequest(ShopOrderStatus Status, string? Courier = null, string? TrackingNumber = null);

public sealed class UpdateShopOrderStatusRequestValidator : AbstractValidator<UpdateShopOrderStatusRequest>
{
    public UpdateShopOrderStatusRequestValidator()
    {
        RuleFor(x => x.Status).Must(s => s is ShopOrderStatus.Packed or ShopOrderStatus.Shipped or ShopOrderStatus.Delivered)
            .WithMessage("Status must be Packed, Shipped or Delivered.");
        RuleFor(x => x.Courier).NotEmpty().When(x => x.Status == ShopOrderStatus.Shipped).MaximumLength(60);
        RuleFor(x => x.TrackingNumber).NotEmpty().When(x => x.Status == ShopOrderStatus.Shipped).MaximumLength(60);
    }
}

/// <param name="Reason">Shown to the buyer. Audited.</param>
public sealed record AdminCancelShopOrderRequest(string Reason);

public sealed class AdminCancelShopOrderRequestValidator : AbstractValidator<AdminCancelShopOrderRequest>
{
    public AdminCancelShopOrderRequestValidator() => RuleFor(x => x.Reason).NotEmpty().MaximumLength(500);
}

/// <summary>Shop limits shared by services and validators.</summary>
public static class ShopRules
{
    public const int MaxQuantityPerLine = 10;

    public const int MaxCartLines = 30;

    /// <summary>Stock at or below this shows a warning in admin.</summary>
    public const int LowStockLevel = 3;

    public static bool BeHttpsUrl(string? value) =>
        string.IsNullOrWhiteSpace(value)
        || (value.Length <= 500 && Uri.TryCreate(value.Trim(), UriKind.Absolute, out var uri) && uri.Scheme == Uri.UriSchemeHttps);
}
