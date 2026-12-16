using JyotishKalash.Application.Common;
using JyotishKalash.Application.Consultations;
using JyotishKalash.Application.Notifications;
using JyotishKalash.Application.Payments;
using JyotishKalash.Domain.Auditing;
using JyotishKalash.Domain.Payments;
using JyotishKalash.Domain.Shop;
using Microsoft.EntityFrameworkCore;

namespace JyotishKalash.Application.Shop;

/// <summary>
/// Admin side of the shop: categories, products (both languages, images, order), stock adjustments with a reason,
/// orders by status, status changes with tracking, and cancel + refund. Every change is audited.
/// </summary>
public sealed class AdminShopService(
    IAppDbContext db,
    ConsultationScheduler scheduler,
    ShopOrderService orders,
    RefundService refunds,
    IAuditLogger audit,
    INotificationEvents events,
    TimeProvider timeProvider)
{
    // ---------- Categories ----------

    public async Task<IReadOnlyList<AdminShopCategoryDto>> ListCategoriesAsync(Guid? astrologerId, CancellationToken cancellationToken)
    {
        var astrologer = await scheduler.ResolveAdminAstrologerAsync(astrologerId, cancellationToken);
        return await db.ShopCategories.AsNoTracking()
            .Where(c => c.AstrologerId == astrologer)
            .OrderBy(c => c.SortOrder).ThenBy(c => c.NameEn)
            .Select(c => new AdminShopCategoryDto(c.Id, c.NameEn, c.NameHi, c.Slug, c.ImageUrl, c.SortOrder, c.IsActive,
                db.ShopProducts.Count(p => p.CategoryId == c.Id)))
            .ToListAsync(cancellationToken);
    }

    public async Task<AdminShopCategoryDto> CreateCategoryAsync(Guid adminId, Guid? astrologerId, SaveShopCategoryRequest request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);

        var astrologer = await scheduler.ResolveAdminAstrologerAsync(astrologerId, cancellationToken);
        await EnsureSlugFreeAsync(astrologer, request.Slug, null, cancellationToken);
        var last = await db.ShopCategories.Where(c => c.AstrologerId == astrologer).MaxAsync(c => (int?)c.SortOrder, cancellationToken) ?? -1;
        var category = new ShopCategory { AstrologerId = astrologer, NameEn = string.Empty, NameHi = string.Empty, Slug = string.Empty, SortOrder = last + 1 };
        Apply(category, request);
        db.ShopCategories.Add(category);
        audit.Record(ActorType.Admin, adminId, "shop_category.create", nameof(ShopCategory), category.Id.ToString(), request);
        await db.SaveChangesAsync(cancellationToken);
        return new AdminShopCategoryDto(category.Id, category.NameEn, category.NameHi, category.Slug, category.ImageUrl, category.SortOrder, category.IsActive, 0);
    }

    public async Task<AdminShopCategoryDto> UpdateCategoryAsync(Guid adminId, Guid? astrologerId, Guid id, SaveShopCategoryRequest request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);

        var astrologer = await scheduler.ResolveAdminAstrologerAsync(astrologerId, cancellationToken);
        var category = await db.ShopCategories.FirstOrDefaultAsync(c => c.Id == id && c.AstrologerId == astrologer, cancellationToken)
            ?? throw new NotFoundException("Category");
        await EnsureSlugFreeAsync(astrologer, request.Slug, id, cancellationToken);
        Apply(category, request);
        audit.Record(ActorType.Admin, adminId, "shop_category.update", nameof(ShopCategory), category.Id.ToString(), request);
        await db.SaveChangesAsync(cancellationToken);
        var count = await db.ShopProducts.CountAsync(p => p.CategoryId == id, cancellationToken);
        return new AdminShopCategoryDto(category.Id, category.NameEn, category.NameHi, category.Slug, category.ImageUrl, category.SortOrder, category.IsActive, count);
    }

    public async Task ReorderCategoriesAsync(Guid adminId, Guid? astrologerId, ReorderRequest request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);

        var astrologer = await scheduler.ResolveAdminAstrologerAsync(astrologerId, cancellationToken);
        var categories = await db.ShopCategories.Where(c => c.AstrologerId == astrologer).ToListAsync(cancellationToken);
        ApplyOrder(categories, request.Ids, c => c.Id, (c, i) => c.SortOrder = i);
        audit.Record(ActorType.Admin, adminId, "shop_category.reorder", nameof(ShopCategory), null, request);
        await db.SaveChangesAsync(cancellationToken);
    }

    // ---------- Products ----------

    public async Task<PagedResult<AdminShopProductDto>> ListProductsAsync(Guid? astrologerId, AdminShopProductsQuery query, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(query);

        var astrologer = await scheduler.ResolveAdminAstrologerAsync(astrologerId, cancellationToken);
        var products = db.ShopProducts.AsNoTracking().Where(p => p.AstrologerId == astrologer);
        if (query.CategoryId is { } categoryId)
        {
            products = products.Where(p => p.CategoryId == categoryId);
        }

        if (!string.IsNullOrWhiteSpace(query.Q))
        {
            var q = query.Q.Trim();
            products = products.Where(p => p.NameEn.Contains(q) || p.NameHi.Contains(q) || p.Sku.Contains(q));
        }

        if (query.LowStock == true)
        {
            products = products.Where(p => p.Stock <= ShopRules.LowStockLevel);
        }

        var total = await products.CountAsync(cancellationToken);
        var page = await products.Include(p => p.Images)
            .OrderBy(p => p.SortOrder).ThenBy(p => p.NameEn)
            .Skip((query.Page - 1) * query.PageSize).Take(query.PageSize)
            .ToListAsync(cancellationToken);
        return new PagedResult<AdminShopProductDto>(page.Select(ToDto).ToList(), query.Page, query.PageSize, total);
    }

    public async Task<AdminShopProductDto> GetProductAsync(Guid? astrologerId, Guid id, CancellationToken cancellationToken)
    {
        var astrologer = await scheduler.ResolveAdminAstrologerAsync(astrologerId, cancellationToken);
        var product = await db.ShopProducts.AsNoTracking().Include(p => p.Images).FirstOrDefaultAsync(p => p.Id == id && p.AstrologerId == astrologer, cancellationToken)
            ?? throw new NotFoundException("Product");
        return ToDto(product);
    }

    public async Task<AdminShopProductDto> CreateProductAsync(Guid adminId, Guid? astrologerId, SaveShopProductRequest request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);

        var astrologer = await scheduler.ResolveAdminAstrologerAsync(astrologerId, cancellationToken);
        await EnsureCategoryAsync(astrologer, request.CategoryId, cancellationToken);
        await EnsureSkuFreeAsync(astrologer, request.Sku, null, cancellationToken);
        var last = await db.ShopProducts.Where(p => p.AstrologerId == astrologer).MaxAsync(p => (int?)p.SortOrder, cancellationToken) ?? -1;
        var product = new ShopProduct { AstrologerId = astrologer, NameEn = string.Empty, NameHi = string.Empty, Sku = string.Empty, Stock = request.InitialStock, SortOrder = last + 1 };
        Apply(product, request);
        db.ShopProducts.Add(product);
        audit.Record(ActorType.Admin, adminId, "shop_product.create", nameof(ShopProduct), product.Id.ToString(), request);
        await db.SaveChangesAsync(cancellationToken);
        return ToDto(product);
    }

    public async Task<AdminShopProductDto> UpdateProductAsync(Guid adminId, Guid? astrologerId, Guid id, SaveShopProductRequest request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);

        var astrologer = await scheduler.ResolveAdminAstrologerAsync(astrologerId, cancellationToken);
        var product = await db.ShopProducts.Include(p => p.Images).FirstOrDefaultAsync(p => p.Id == id && p.AstrologerId == astrologer, cancellationToken)
            ?? throw new NotFoundException("Product");
        await EnsureCategoryAsync(astrologer, request.CategoryId, cancellationToken);
        await EnsureSkuFreeAsync(astrologer, request.Sku, id, cancellationToken);
        db.ShopProductImages.RemoveRange(product.Images);
        product.Images.Clear();
        Apply(product, request);
        // Image ids are generated up front, so EF would treat them as existing rows (UPDATE hits 0 rows and
        // surfaces as a concurrency conflict). Mark them as new explicitly.
        db.ShopProductImages.AddRange(product.Images);
        audit.Record(ActorType.Admin, adminId, "shop_product.update", nameof(ShopProduct), product.Id.ToString(), request);
        await SaveOrConflictAsync(cancellationToken);
        return ToDto(product);
    }

    public async Task ReorderProductsAsync(Guid adminId, Guid? astrologerId, ReorderRequest request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);

        var astrologer = await scheduler.ResolveAdminAstrologerAsync(astrologerId, cancellationToken);
        var ids = request.Ids.ToList();
        var products = await db.ShopProducts.Where(p => p.AstrologerId == astrologer && ids.Contains(p.Id)).ToListAsync(cancellationToken);
        if (products.Count != ids.Count)
        {
            throw new AppException(400, "shop.reorder_mismatch", "Every id must be one of your products.");
        }

        for (var i = 0; i < ids.Count; i++)
        {
            products.First(p => p.Id == ids[i]).SortOrder = i;
        }

        audit.Record(ActorType.Admin, adminId, "shop_product.reorder", nameof(ShopProduct), null, request);
        await SaveOrConflictAsync(cancellationToken);
    }

    /// <summary>Adds or removes stock with a reason. Uses the same concurrency check as sales, so a sale is never overwritten.</summary>
    public async Task<AdminShopProductDto> AdjustStockAsync(Guid adminId, Guid? astrologerId, Guid id, AdjustStockRequest request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);

        var astrologer = await scheduler.ResolveAdminAstrologerAsync(astrologerId, cancellationToken);
        for (var attempt = 1; ; attempt++)
        {
            db.ClearChangeTracker();
            var product = await db.ShopProducts.Include(p => p.Images).FirstOrDefaultAsync(p => p.Id == id && p.AstrologerId == astrologer, cancellationToken)
                ?? throw new NotFoundException("Product");
            var before = product.Stock;
            if (before + request.Delta < 0)
            {
                throw new ConflictException("shop.stock_negative", "Stock cannot go below zero.", $"Only {before} in stock.");
            }

            product.Stock = before + request.Delta;
            audit.Record(ActorType.Admin, adminId, "shop_product.stock_adjust", nameof(ShopProduct), product.Id.ToString(),
                new { before, after = product.Stock, request.Delta, request.Reason });
            try
            {
                await db.SaveChangesAsync(cancellationToken);
                return ToDto(product);
            }
            catch (DbUpdateConcurrencyException) when (attempt < 5)
            {
                // A sale changed the stock meanwhile: apply the delta to the new figure.
            }
        }
    }

    // ---------- Orders ----------

    public async Task<PagedResult<AdminShopOrderListItem>> ListOrdersAsync(Guid? astrologerId, AdminShopOrdersQuery query, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(query);

        var astrologer = await scheduler.ResolveAdminAstrologerAsync(astrologerId, cancellationToken);
        var list = db.ShopOrders.AsNoTracking().Where(o => o.AstrologerId == astrologer);
        list = query.Status is { } status
            ? list.Where(o => o.Status == status)
            : list.Where(o => o.Status != ShopOrderStatus.PendingPayment && o.Status != ShopOrderStatus.Expired);
        if (!string.IsNullOrWhiteSpace(query.Q))
        {
            var q = query.Q.Trim();
            list = list.Where(o => o.OrderNumber.Contains(q) || db.Users.Any(u => u.Id == o.UserId && ((u.Name != null && u.Name.Contains(q)) || u.PhoneNumber.Contains(q))));
        }

        var total = await list.CountAsync(cancellationToken);
        var rows = await list.OrderByDescending(o => o.PaidAt ?? o.CreatedAt)
            .Skip((query.Page - 1) * query.PageSize).Take(query.PageSize)
            .Select(o => new
            {
                o.Id, o.OrderNumber, o.Status, o.UserId, o.AddressSnapshotJson, o.TotalPaise, o.CreatedAt, o.PaidAt,
                Count = o.Items.Sum(i => i.Quantity),
                UserName = db.Users.IgnoreQueryFilters().Where(u => u.Id == o.UserId).Select(u => u.Name).FirstOrDefault(),
            })
            .ToListAsync(cancellationToken);
        var items = rows.Select(r => new AdminShopOrderListItem(
            r.Id, r.OrderNumber, r.Status, r.UserId, r.UserName, ShopOrderService.ReadAddress(r.AddressSnapshotJson)?.City, r.Count, r.TotalPaise, r.CreatedAt, r.PaidAt)).ToList();
        return new PagedResult<AdminShopOrderListItem>(items, query.Page, query.PageSize, total);
    }

    public async Task<AdminShopOrderDto> GetOrderAsync(Guid? astrologerId, Guid id, CancellationToken cancellationToken)
    {
        var astrologer = await scheduler.ResolveAdminAstrologerAsync(astrologerId, cancellationToken);
        var order = await db.ShopOrders.AsNoTracking().Include(o => o.Items).FirstOrDefaultAsync(o => o.Id == id && o.AstrologerId == astrologer, cancellationToken)
            ?? throw new NotFoundException("Order");
        var user = await db.Users.IgnoreQueryFilters().AsNoTracking().Where(u => u.Id == order.UserId).Select(u => new { u.Name, u.PhoneNumber }).FirstOrDefaultAsync(cancellationToken);
        var dto = await orders.ToDtoAsync(order, cancellationToken);
        return new AdminShopOrderDto(dto, order.UserId, user?.Name, user?.PhoneNumber, NextStatuses(order.Status));
    }

    /// <summary>Moves a paid order along: Paid → Packed → Shipped (courier and tracking required) → Delivered.</summary>
    public async Task<AdminShopOrderDto> UpdateOrderStatusAsync(Guid adminId, Guid? astrologerId, Guid id, UpdateShopOrderStatusRequest request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);

        var astrologer = await scheduler.ResolveAdminAstrologerAsync(astrologerId, cancellationToken);
        var order = await db.ShopOrders.FirstOrDefaultAsync(o => o.Id == id && o.AstrologerId == astrologer, cancellationToken)
            ?? throw new NotFoundException("Order");
        if (!NextStatuses(order.Status).Contains(request.Status))
        {
            throw new ConflictException("shop.invalid_status_change", $"An order that is {order.Status} cannot be marked {request.Status}.");
        }

        var now = timeProvider.GetUtcNow();
        var from = order.Status;
        order.Status = request.Status;
        switch (request.Status)
        {
            case ShopOrderStatus.Packed:
                order.PackedAt = now;
                break;
            case ShopOrderStatus.Shipped:
                order.PackedAt ??= now;
                order.ShippedAt = now;
                order.Courier = request.Courier!.Trim();
                order.TrackingNumber = request.TrackingNumber!.Trim();
                break;
            case ShopOrderStatus.Delivered:
                order.DeliveredAt = now;
                break;
        }

        audit.Record(ActorType.Admin, adminId, "shop_order.status", nameof(ShopOrder), order.Id.ToString(),
            new { order.OrderNumber, from, to = request.Status, request.Courier, request.TrackingNumber });
        await SaveOrConflictAsync(cancellationToken);
        if (request.Status is ShopOrderStatus.Shipped or ShopOrderStatus.Delivered)
        {
            await events.ShopOrderProgressedAsync(id, cancellationToken);
        }

        return await GetOrderAsync(astrologerId, id, cancellationToken);
    }

    /// <summary>Cancels an order not yet shipped. A paid order gets its stock back and a full automatic refund.</summary>
    public async Task<AdminShopOrderDto> CancelOrderAsync(Guid adminId, Guid? astrologerId, Guid id, AdminCancelShopOrderRequest request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);

        var astrologer = await scheduler.ResolveAdminAstrologerAsync(astrologerId, cancellationToken);
        if (!await db.ShopOrders.AsNoTracking().AnyAsync(o => o.Id == id && o.AstrologerId == astrologer, cancellationToken))
        {
            throw new NotFoundException("Order");
        }

        var reason = request.Reason.Trim();
        var outcome = await orders.CancelOrderAsync(id, reason, userCancel: false, ActorType.Admin, adminId, cancellationToken);
        if (outcome.WasPaid)
        {
            await refunds.RefundPurposeAsync(PaymentPurposeType.ShopOrder, id, $"Order cancelled by the seller: {reason}", ActorType.Admin, adminId, cancellationToken);
        }

        await events.ShopOrderCancelledAsync(id, byAdmin: true, cancellationToken);
        return await GetOrderAsync(astrologerId, id, cancellationToken);
    }

    // ---------- Helpers ----------

    internal static IReadOnlyList<ShopOrderStatus> NextStatuses(ShopOrderStatus status) => status switch
    {
        ShopOrderStatus.Paid => [ShopOrderStatus.Packed, ShopOrderStatus.Shipped],
        ShopOrderStatus.Packed => [ShopOrderStatus.Shipped],
        ShopOrderStatus.Shipped => [ShopOrderStatus.Delivered],
        _ => [],
    };

    private static void Apply(ShopCategory category, SaveShopCategoryRequest request)
    {
        category.NameEn = request.NameEn.Trim();
        category.NameHi = request.NameHi.Trim();
        category.Slug = request.Slug.Trim();
        category.ImageUrl = string.IsNullOrWhiteSpace(request.ImageUrl) ? null : request.ImageUrl.Trim();
        category.IsActive = request.IsActive;
    }

    private static void Apply(ShopProduct product, SaveShopProductRequest request)
    {
        product.CategoryId = request.CategoryId;
        product.NameEn = request.NameEn.Trim();
        product.NameHi = request.NameHi.Trim();
        product.DescriptionEn = Clean(request.DescriptionEn);
        product.DescriptionHi = Clean(request.DescriptionHi);
        product.BenefitsEn = Clean(request.BenefitsEn);
        product.BenefitsHi = Clean(request.BenefitsHi);
        product.Sku = request.Sku.Trim().ToUpperInvariant();
        product.PricePaise = request.PricePaise;
        product.MrpPaise = request.MrpPaise;
        product.GstRatePercent = request.GstRatePercent;
        product.HsnCode = Clean(request.HsnCode);
        product.WeightGrams = request.WeightGrams;
        product.IsCertified = request.IsCertified;
        product.CertificateInfo = request.IsCertified ? Clean(request.CertificateInfo) : null;
        product.IsFeatured = request.IsFeatured;
        product.IsActive = request.IsActive;
        var images = request.Images ?? [];
        for (var i = 0; i < images.Count; i++)
        {
            product.Images.Add(new ShopProductImage { ProductId = product.Id, Url = images[i].Trim(), SortOrder = i });
        }
    }

    private static AdminShopProductDto ToDto(ShopProduct p) => new(
        p.Id, p.CategoryId, p.NameEn, p.NameHi, p.DescriptionEn, p.DescriptionHi, p.BenefitsEn, p.BenefitsHi, p.Sku, p.PricePaise, p.MrpPaise,
        p.GstRatePercent, p.HsnCode, p.Stock, p.Stock <= ShopRules.LowStockLevel, p.WeightGrams, p.IsCertified, p.CertificateInfo, p.IsFeatured,
        p.IsActive, p.SortOrder, p.Images.OrderBy(i => i.SortOrder).Select(i => i.Url).ToList());

    private static void ApplyOrder<T>(List<T> items, IReadOnlyList<Guid> ids, Func<T, Guid> id, Action<T, int> set)
    {
        if (items.Count != ids.Count || items.Any(i => !ids.Contains(id(i))))
        {
            throw new AppException(400, "shop.reorder_mismatch", "List every id exactly once.");
        }

        for (var i = 0; i < ids.Count; i++)
        {
            set(items.First(x => id(x) == ids[i]), i);
        }
    }

    private async Task EnsureSlugFreeAsync(Guid astrologer, string slug, Guid? except, CancellationToken cancellationToken)
    {
        var value = slug.Trim();
        if (await db.ShopCategories.AnyAsync(c => c.AstrologerId == astrologer && c.Slug == value && c.Id != except, cancellationToken))
        {
            throw new ConflictException("shop.slug_taken", "Another category uses this slug.");
        }
    }

    private async Task EnsureSkuFreeAsync(Guid astrologer, string sku, Guid? except, CancellationToken cancellationToken)
    {
        var value = sku.Trim().ToUpperInvariant();
        if (await db.ShopProducts.AnyAsync(p => p.AstrologerId == astrologer && p.Sku == value && p.Id != except, cancellationToken))
        {
            throw new ConflictException("shop.sku_taken", "Another product uses this SKU.");
        }
    }

    private async Task EnsureCategoryAsync(Guid astrologer, Guid categoryId, CancellationToken cancellationToken)
    {
        if (!await db.ShopCategories.AnyAsync(c => c.Id == categoryId && c.AstrologerId == astrologer, cancellationToken))
        {
            throw new AppException(400, "shop.category_unknown", "Choose one of your categories.");
        }
    }

    private async Task SaveOrConflictAsync(CancellationToken cancellationToken)
    {
        try
        {
            await db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateConcurrencyException)
        {
            db.ClearChangeTracker();
            throw new ConflictException("shop.changed", "This was changed meanwhile (for example by a sale). Reload and try again.");
        }
    }

    private static string? Clean(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();
}
