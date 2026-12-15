using System.Security.Cryptography;
using System.Text.Json;
using JyotishKalash.Application.Common;
using JyotishKalash.Application.Consultations;
using JyotishKalash.Application.Notifications;
using JyotishKalash.Application.Payments;
using JyotishKalash.Application.Users;
using JyotishKalash.Domain.Auditing;
using JyotishKalash.Domain.Payments;
using JyotishKalash.Domain.Settings;
using JyotishKalash.Domain.Shop;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace JyotishKalash.Application.Shop;

/// <summary>
/// The buyer's side of orders: place (from the cart), list, view, cancel, invoice; and the expiry sweep. Stock is checked
/// when the order is placed and again before paying, and reduced only when the payment is captured
/// (<see cref="ShopOrderPaymentHandler"/>).
/// </summary>
public sealed class ShopOrderService(
    IAppDbContext db,
    ConsultationScheduler scheduler,
    RefundService refunds,
    IAuditLogger audit,
    INotificationEvents events,
    IOptions<ShopOptions> options,
    TimeProvider timeProvider)
{
    private const string OrderNumberAlphabet = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    private DateTimeOffset Now => timeProvider.GetUtcNow();

    public async Task<ShopOrderDto> CreateAsync(Guid userId, CreateShopOrderRequest request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);

        await CurrentUser.GetActiveAsync(db, userId, cancellationToken);
        var astrologer = await scheduler.GetPublicAstrologerAsync(cancellationToken)
            ?? throw new ConflictException("shop.unavailable", "The shop is not open right now.");
        var address = await db.Addresses.AsNoTracking().FirstOrDefaultAsync(a => a.Id == request.AddressId && a.UserId == userId, cancellationToken)
            ?? throw new NotFoundException("Address");

        var cart = await db.ShopCartItems.AsNoTracking().Where(i => i.UserId == userId).OrderBy(i => i.CreatedAt).ToListAsync(cancellationToken);
        if (cart.Count == 0)
        {
            throw new ConflictException("shop.cart_empty", "Your cart is empty.");
        }

        var ids = cart.Select(i => i.ProductId).ToList();
        var products = await db.ShopProducts.AsNoTracking()
            .Where(p => ids.Contains(p.Id) && p.AstrologerId == astrologer.Id && p.IsActive
                && db.ShopCategories.Any(c => c.Id == p.CategoryId && c.IsActive))
            .ToDictionaryAsync(p => p.Id, cancellationToken);
        foreach (var line in cart)
        {
            if (!products.TryGetValue(line.ProductId, out var product))
            {
                throw new ConflictException("shop.product_unavailable", "A product in your cart is no longer available.", "Remove it from your cart and try again.");
            }

            if (line.Quantity > product.Stock)
            {
                throw new ConflictException("shop.insufficient_stock", "Not enough stock.",
                    product.Stock == 0 ? $"{product.NameEn} is sold out." : $"Only {product.Stock} of {product.NameEn} left.");
            }
        }

        var rule = await ShopService.ShippingRuleAsync(db, cancellationToken);
        var totals = ShopPricing.Price(cart.Select(l => new PricingLine(products[l.ProductId].PricePaise, l.Quantity, products[l.ProductId].GstRatePercent)).ToList(), rule);

        var order = new ShopOrder
        {
            AstrologerId = astrologer.Id,
            OrderNumber = "S-" + RandomNumberGenerator.GetString(OrderNumberAlphabet, 6),
            UserId = userId,
            AddressSnapshotJson = JsonSerializer.Serialize(
                new AddressSnapshot(address.Name, address.Phone, address.Line1, address.Line2, address.City, address.State, address.Pincode, address.Landmark), JsonOptions),
            SubtotalPaise = totals.SubtotalPaise,
            ShippingPaise = totals.ShippingPaise,
            TaxPaise = totals.TaxPaise,
            TotalPaise = totals.TotalPaise,
            Notes = string.IsNullOrWhiteSpace(request.Notes) ? null : request.Notes.Trim(),
            ExpiresAt = Now.AddMinutes(options.Value.OrderExpiryMinutes),
        };
        for (var i = 0; i < cart.Count; i++)
        {
            var product = products[cart[i].ProductId];
            order.Items.Add(new ShopOrderItem
            {
                OrderId = order.Id,
                ProductId = product.Id,
                NameEnSnapshot = product.NameEn,
                NameHiSnapshot = product.NameHi,
                SkuSnapshot = product.Sku,
                HsnCodeSnapshot = product.HsnCode,
                PricePaise = product.PricePaise,
                Quantity = cart[i].Quantity,
                GstRatePercent = product.GstRatePercent,
                TaxPaise = totals.Lines[i].TaxPaise,
            });
        }

        db.ShopOrders.Add(order);
        audit.Record(ActorType.User, userId, "shop_order.create", nameof(ShopOrder), order.Id.ToString(),
            new { order.OrderNumber, order.SubtotalPaise, order.ShippingPaise, order.TotalPaise, lines = order.Items.Count });
        await db.SaveChangesAsync(cancellationToken);
        return await GetAsync(userId, order.Id, cancellationToken);
    }

    public async Task<PagedResult<ShopOrderListItemDto>> ListMineAsync(Guid userId, PageRequest page, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(page);

        // Unpaid orders that lapsed are noise for the buyer; they are left out.
        var orders = db.ShopOrders.AsNoTracking().Where(o => o.UserId == userId && o.Status != ShopOrderStatus.Expired);
        var total = await orders.CountAsync(cancellationToken);
        var rows = await orders.OrderByDescending(o => o.CreatedAt)
            .Skip((page.Page - 1) * page.PageSize).Take(page.PageSize)
            .Select(o => new
            {
                o.Id, o.OrderNumber, o.Status, o.TotalPaise, o.CreatedAt, o.ExpiresAt,
                Count = o.Items.Sum(i => i.Quantity),
                First = o.Items.OrderBy(i => i.CreatedAt).Select(i => new { i.NameEnSnapshot, i.NameHiSnapshot, i.ProductId }).FirstOrDefault(),
            })
            .ToListAsync(cancellationToken);
        var productIds = rows.Where(r => r.First != null).Select(r => r.First!.ProductId).Distinct().ToList();
        var images = await FirstImagesAsync(productIds, cancellationToken);
        var items = rows.Select(r => new ShopOrderListItemDto(
            r.Id, r.OrderNumber, Effective(r.Status, r.ExpiresAt), r.TotalPaise, r.Count, r.First?.NameEnSnapshot ?? string.Empty, r.First?.NameHiSnapshot ?? string.Empty,
            r.First is null ? null : images.GetValueOrDefault(r.First.ProductId), r.CreatedAt)).ToList();
        return new PagedResult<ShopOrderListItemDto>(items, page.Page, page.PageSize, total);
    }

    public async Task<ShopOrderDto> GetAsync(Guid userId, Guid orderId, CancellationToken cancellationToken)
    {
        var order = await db.ShopOrders.AsNoTracking().Include(o => o.Items).FirstOrDefaultAsync(o => o.Id == orderId && o.UserId == userId, cancellationToken)
            ?? throw new NotFoundException("Order");
        return await ToDtoAsync(order, cancellationToken);
    }

    /// <summary>
    /// Cancels an order that is not yet packed. An unpaid order is just cancelled; a paid one gets its stock back and a
    /// full automatic refund.
    /// </summary>
    public async Task<ShopOrderDto> CancelAsync(Guid userId, Guid orderId, CancelShopOrderRequest request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);

        var exists = await db.ShopOrders.AsNoTracking().AnyAsync(o => o.Id == orderId && o.UserId == userId, cancellationToken);
        if (!exists)
        {
            throw new NotFoundException("Order");
        }

        var reason = string.IsNullOrWhiteSpace(request.Reason) ? "Cancelled by the buyer." : request.Reason.Trim();
        var outcome = await CancelOrderAsync(orderId, reason, userCancel: true, ActorType.User, userId, cancellationToken);
        if (outcome.WasPaid)
        {
            await refunds.RefundPurposeAsync(PaymentPurposeType.ShopOrder, orderId, "Order cancelled by the buyer.", ActorType.User, userId, cancellationToken);
        }

        await events.ShopOrderCancelledAsync(orderId, byAdmin: false, cancellationToken);
        return await GetAsync(userId, orderId, cancellationToken);
    }

    /// <summary>A printable HTML tax invoice, once the order is paid.</summary>
    public async Task<string> GetInvoiceHtmlAsync(Guid userId, Guid orderId, CancellationToken cancellationToken)
    {
        var order = await db.ShopOrders.AsNoTracking().Include(o => o.Items).FirstOrDefaultAsync(o => o.Id == orderId && o.UserId == userId, cancellationToken)
            ?? throw new NotFoundException("Order");
        if (order.InvoiceNumber is null || order.PaidAt is null)
        {
            throw new ConflictException("shop.invoice_unavailable", "The invoice is available once the order is paid.");
        }

        var seller = await db.AppSettings.AsNoTracking().FirstOrDefaultAsync(cancellationToken) ?? new AppSettings();
        return ShopInvoice.Render(order, ReadAddress(order.AddressSnapshotJson), seller, scheduler.Zone);
    }

    /// <summary>
    /// Marks unpaid orders whose time ran out as Expired. Orders with a payment that Razorpay is still holding, or that
    /// was captured and not yet handled, are left for the payment to settle.
    /// </summary>
    public async Task<int> ExpireAsync(CancellationToken cancellationToken)
    {
        var now = Now;
        var due = await db.ShopOrders
            .Where(o => o.Status == ShopOrderStatus.PendingPayment && o.ExpiresAt <= now
                && !db.Payments.Any(p => p.PurposeType == PaymentPurposeType.ShopOrder && p.PurposeId == o.Id
                    && (p.Status == PaymentStatus.Authorized || (p.Status == PaymentStatus.Captured && p.FulfilledAt == null))))
            .OrderBy(o => o.ExpiresAt)
            .Take(200)
            .ToListAsync(cancellationToken);
        foreach (var order in due)
        {
            order.Status = ShopOrderStatus.Expired;
            order.CancelledAt = now;
            order.CancelReason = "Not paid in time.";
        }

        if (due.Count == 0)
        {
            return 0;
        }

        try
        {
            await db.SaveChangesAsync(cancellationToken);
            return due.Count;
        }
        catch (DbUpdateConcurrencyException)
        {
            // A payment or the buyer got there first; the next sweep looks again.
            db.ClearChangeTracker();
            return 0;
        }
    }

    // ---------- Shared with admin and the payment handler ----------

    /// <summary>Result of <see cref="CancelOrderAsync"/>: whether it was paid (so a refund is due).</summary>
    internal sealed record CancelOutcome(bool WasPaid);

    /// <summary>
    /// Cancels the order in one save: puts stock back for a paid order and sets the final status (Cancelled when unpaid,
    /// Refunded when paid). Retries on concurrency conflicts, re-checking the status each time.
    /// </summary>
    internal async Task<CancelOutcome> CancelOrderAsync(Guid orderId, string reason, bool userCancel, ActorType actor, Guid? actorId, CancellationToken cancellationToken)
    {
        for (var attempt = 1; ; attempt++)
        {
            db.ClearChangeTracker();
            var order = await db.ShopOrders.Include(o => o.Items).FirstAsync(o => o.Id == orderId, cancellationToken);
            var cancellable = userCancel
                ? order.UserCanCancel
                : order.Status is ShopOrderStatus.PendingPayment or ShopOrderStatus.Paid or ShopOrderStatus.Packed;
            if (!cancellable)
            {
                throw new ConflictException("shop.not_cancellable",
                    userCancel ? "This order can no longer be cancelled." : "Shipped, delivered or closed orders cannot be cancelled here.");
            }

            var wasPaid = order.Status is ShopOrderStatus.Paid or ShopOrderStatus.Packed;
            if (wasPaid)
            {
                await AdjustStockAsync(order.Items.Select(i => (i.ProductId, i.Quantity)), cancellationToken);
            }

            order.Status = wasPaid ? ShopOrderStatus.Refunded : ShopOrderStatus.Cancelled;
            order.CancelledAt = Now;
            order.CancelReason = reason;
            audit.Record(actor, actorId, "shop_order.cancel", nameof(ShopOrder), order.Id.ToString(), new { order.OrderNumber, reason, wasPaid, restocked = wasPaid });
            try
            {
                await db.SaveChangesAsync(cancellationToken);
                return new CancelOutcome(wasPaid);
            }
            catch (DbUpdateConcurrencyException) when (attempt < 5)
            {
                // Another sale, an admin edit or the payment moved first: read again and decide again.
            }
        }
    }

    /// <summary>Adds (positive) or removes (negative) stock on tracked products; the caller saves.</summary>
    internal async Task AdjustStockAsync(IEnumerable<(Guid ProductId, int Delta)> changes, CancellationToken cancellationToken)
    {
        var byProduct = changes.GroupBy(c => c.ProductId).ToDictionary(g => g.Key, g => g.Sum(c => c.Delta));
        var ids = byProduct.Keys.ToList();
        var products = await db.ShopProducts.Where(p => ids.Contains(p.Id)).ToListAsync(cancellationToken);
        foreach (var product in products)
        {
            product.Stock += byProduct[product.Id];
        }
    }

    internal async Task<ShopOrderDto> ToDtoAsync(ShopOrder order, CancellationToken cancellationToken)
    {
        var images = await FirstImagesAsync(order.Items.Select(i => i.ProductId).Distinct().ToList(), cancellationToken);
        var payment = (await PurposePayments.GetAsync(db, PaymentPurposeType.ShopOrder, [order.Id], cancellationToken)).GetValueOrDefault(order.Id);
        var status = Effective(order.Status, order.ExpiresAt);
        var items = order.Items.OrderBy(i => i.CreatedAt).Select(i => new ShopOrderItemDto(
            i.ProductId, i.NameEnSnapshot, i.NameHiSnapshot, i.SkuSnapshot, images.GetValueOrDefault(i.ProductId), i.PricePaise, i.Quantity,
            i.PricePaise * i.Quantity, i.GstRatePercent, i.TaxPaise)).ToList();
        var pending = status == ShopOrderStatus.PendingPayment;
        return new ShopOrderDto(
            order.Id, order.OrderNumber, status, items, order.SubtotalPaise, order.ShippingPaise, order.TaxPaise, order.TotalPaise,
            ReadAddress(order.AddressSnapshotJson), order.Notes, order.Courier, order.TrackingNumber, order.CancelReason,
            status is ShopOrderStatus.PendingPayment or ShopOrderStatus.Paid, pending, pending ? order.ExpiresAt : null, order.InvoiceNumber,
            Timeline(order, status), payment, order.CreatedAt);
    }

    internal static AddressSnapshot? ReadAddress(string json)
    {
        if (string.IsNullOrEmpty(json) || json == "{}")
        {
            return null;
        }

        return JsonSerializer.Deserialize<AddressSnapshot>(json, JsonOptions);
    }

    /// <summary>An unpaid order past its time shows as Expired even before the sweep stores it.</summary>
    private ShopOrderStatus Effective(ShopOrderStatus status, DateTimeOffset expiresAt) =>
        status == ShopOrderStatus.PendingPayment && expiresAt <= Now ? ShopOrderStatus.Expired : status;

    private static List<ShopOrderStepDto> Timeline(ShopOrder order, ShopOrderStatus status)
    {
        var steps = new List<ShopOrderStepDto> { new(ShopOrderStatus.PendingPayment, order.CreatedAt) };
        void Add(ShopOrderStatus s, DateTimeOffset? at)
        {
            if (at is { } value)
            {
                steps.Add(new ShopOrderStepDto(s, value));
            }
        }

        Add(ShopOrderStatus.Paid, order.PaidAt);
        Add(ShopOrderStatus.Packed, order.PackedAt);
        Add(ShopOrderStatus.Shipped, order.ShippedAt);
        Add(ShopOrderStatus.Delivered, order.DeliveredAt);
        if (status is ShopOrderStatus.Expired or ShopOrderStatus.Cancelled or ShopOrderStatus.Refunded)
        {
            Add(status, order.CancelledAt ?? order.ExpiresAt);
        }

        return steps;
    }

    private async Task<Dictionary<Guid, string>> FirstImagesAsync(List<Guid> productIds, CancellationToken cancellationToken)
    {
        if (productIds.Count == 0)
        {
            return [];
        }

        var rows = await db.ShopProductImages.AsNoTracking().Where(i => productIds.Contains(i.ProductId))
            .Select(i => new { i.ProductId, i.Url, i.SortOrder }).ToListAsync(cancellationToken);
        return rows.GroupBy(r => r.ProductId).ToDictionary(g => g.Key, g => g.OrderBy(r => r.SortOrder).First().Url);
    }
}
