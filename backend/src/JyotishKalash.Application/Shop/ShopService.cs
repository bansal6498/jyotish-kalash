using JyotishKalash.Application.Common;
using JyotishKalash.Application.Consultations;
using JyotishKalash.Domain.Settings;
using JyotishKalash.Domain.Shop;
using Microsoft.EntityFrameworkCore;

namespace JyotishKalash.Application.Shop;

/// <summary>Shop options (<c>Shop</c> section).</summary>
public sealed class ShopOptions
{
    public const string SectionName = "Shop";

    /// <summary>Unpaid orders lapse after this many minutes.</summary>
    public int OrderExpiryMinutes { get; set; } = 30;

    /// <summary>How often the background job marks lapsed orders as expired.</summary>
    public int ExpirySweepSeconds { get; set; } = 60;
}

/// <summary>Public catalogue and the signed-in user's cart. Prices always come from the database.</summary>
public sealed class ShopService(IAppDbContext db, ConsultationScheduler scheduler)
{
    // ---------- Catalogue ----------

    public async Task<IReadOnlyList<ShopCategoryDto>> ListCategoriesAsync(CancellationToken cancellationToken)
    {
        var astrologer = await scheduler.GetPublicAstrologerAsync(cancellationToken);
        if (astrologer is null)
        {
            return [];
        }

        return await db.ShopCategories.AsNoTracking()
            .Where(c => c.AstrologerId == astrologer.Id && c.IsActive)
            .OrderBy(c => c.SortOrder).ThenBy(c => c.NameEn)
            .Select(c => new ShopCategoryDto(c.Id, c.NameEn, c.NameHi, c.Slug, c.ImageUrl))
            .ToListAsync(cancellationToken);
    }

    public async Task<PagedResult<ShopProductListItemDto>> ListProductsAsync(ShopProductsQuery query, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(query);

        var astrologer = await scheduler.GetPublicAstrologerAsync(cancellationToken);
        if (astrologer is null)
        {
            return new PagedResult<ShopProductListItemDto>([], query.Page, query.PageSize, 0);
        }

        var products = Visible(astrologer.Id);
        if (!string.IsNullOrWhiteSpace(query.Category))
        {
            var key = query.Category.Trim();
            var slug = key.ToLowerInvariant();
            products = Guid.TryParse(key, out var categoryId)
                ? products.Where(p => p.CategoryId == categoryId)
                : products.Where(p => db.ShopCategories.Any(c => c.Id == p.CategoryId && c.Slug == slug));
        }

        if (!string.IsNullOrWhiteSpace(query.Q))
        {
            var q = query.Q.Trim();
            products = products.Where(p => p.NameEn.Contains(q) || p.NameHi.Contains(q) || p.Sku.Contains(q));
        }

        if (query.Featured == true)
        {
            products = products.Where(p => p.IsFeatured);
        }

        var total = await products.CountAsync(cancellationToken);
        var items = await products
            .OrderBy(p => p.SortOrder).ThenBy(p => p.NameEn)
            .Skip((query.Page - 1) * query.PageSize).Take(query.PageSize)
            .Select(p => new ShopProductListItemDto(
                p.Id, p.CategoryId, p.NameEn, p.NameHi, p.PricePaise, p.MrpPaise,
                db.ShopProductImages.Where(i => i.ProductId == p.Id).OrderBy(i => i.SortOrder).Select(i => i.Url).FirstOrDefault(),
                p.Stock > 0, p.IsCertified, p.IsFeatured))
            .ToListAsync(cancellationToken);
        return new PagedResult<ShopProductListItemDto>(items, query.Page, query.PageSize, total);
    }

    public async Task<ShopProductDto> GetProductAsync(Guid id, CancellationToken cancellationToken)
    {
        var astrologer = await scheduler.GetPublicAstrologerAsync(cancellationToken) ?? throw new NotFoundException("Product");
        var p = await Visible(astrologer.Id).FirstOrDefaultAsync(x => x.Id == id, cancellationToken) ?? throw new NotFoundException("Product");
        var images = await db.ShopProductImages.AsNoTracking().Where(i => i.ProductId == id).OrderBy(i => i.SortOrder).Select(i => i.Url).ToListAsync(cancellationToken);
        return new ShopProductDto(
            p.Id, p.CategoryId, p.NameEn, p.NameHi, p.DescriptionEn, p.DescriptionHi, p.BenefitsEn, p.BenefitsHi, p.Sku, p.PricePaise, p.MrpPaise,
            p.GstRatePercent, Available(p.Stock), p.WeightGrams, p.IsCertified, p.CertificateInfo, images);
    }

    // ---------- Cart ----------

    public async Task<CartDto> GetCartAsync(Guid userId, CancellationToken cancellationToken)
    {
        var rows = await db.ShopCartItems.AsNoTracking()
            .Where(i => i.UserId == userId)
            .OrderBy(i => i.CreatedAt)
            .Join(db.ShopProducts.AsNoTracking(), i => i.ProductId, p => p.Id, (i, p) => new
            {
                Item = i,
                Product = p,
                CategoryActive = db.ShopCategories.Any(c => c.Id == p.CategoryId && c.IsActive),
                Image = db.ShopProductImages.Where(x => x.ProductId == p.Id).OrderBy(x => x.SortOrder).Select(x => x.Url).FirstOrDefault(),
            })
            .ToListAsync(cancellationToken);

        var lines = rows.Select(r =>
        {
            var available = r.Product.IsActive && r.CategoryActive ? Available(r.Product.Stock) : 0;
            return new CartLineDto(
                r.Product.Id, r.Product.NameEn, r.Product.NameHi, r.Image, r.Product.PricePaise, r.Item.Quantity,
                r.Product.PricePaise * r.Item.Quantity, available, available > 0);
        }).ToList();

        var rule = await ShippingRuleAsync(db, cancellationToken);
        var priced = rows.Zip(lines)
            .Where(x => x.Second.IsAvailable)
            .Select(x => new PricingLine(x.First.Product.PricePaise, Math.Min(x.Second.Quantity, x.Second.AvailableQuantity), x.First.Product.GstRatePercent))
            .ToList();
        var totals = ShopPricing.Price(priced, rule);
        var canCheckout = lines.Count > 0 && lines.All(l => l.IsAvailable && l.Quantity <= l.AvailableQuantity);
        return new CartDto(lines, totals.SubtotalPaise, totals.ShippingPaise, totals.TaxPaise, totals.TotalPaise, rule.FreeFromPaise, canCheckout);
    }

    public async Task<CartDto> AddToCartAsync(Guid userId, AddCartItemRequest request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);

        var product = await PurchasableAsync(request.ProductId, cancellationToken);
        var item = await db.ShopCartItems.FirstOrDefaultAsync(i => i.UserId == userId && i.ProductId == product.Id, cancellationToken);
        if (item is null)
        {
            if (await db.ShopCartItems.CountAsync(i => i.UserId == userId, cancellationToken) >= ShopRules.MaxCartLines)
            {
                throw new ConflictException("shop.cart_full", "Your cart is full.");
            }

            item = new ShopCartItem { UserId = userId, ProductId = product.Id, Quantity = 0 };
            db.ShopCartItems.Add(item);
        }

        var quantity = item.Quantity + request.Quantity;
        EnsureQuantity(product, quantity);
        item.Quantity = quantity;
        await db.SaveChangesAsync(cancellationToken);
        return await GetCartAsync(userId, cancellationToken);
    }

    public async Task<CartDto> UpdateCartItemAsync(Guid userId, Guid productId, UpdateCartItemRequest request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);

        var item = await db.ShopCartItems.FirstOrDefaultAsync(i => i.UserId == userId && i.ProductId == productId, cancellationToken)
            ?? throw new NotFoundException("Cart item");
        var product = await PurchasableAsync(productId, cancellationToken);
        EnsureQuantity(product, request.Quantity);
        item.Quantity = request.Quantity;
        await db.SaveChangesAsync(cancellationToken);
        return await GetCartAsync(userId, cancellationToken);
    }

    public async Task<CartDto> RemoveCartItemAsync(Guid userId, Guid productId, CancellationToken cancellationToken)
    {
        var item = await db.ShopCartItems.FirstOrDefaultAsync(i => i.UserId == userId && i.ProductId == productId, cancellationToken);
        if (item is not null)
        {
            db.ShopCartItems.Remove(item);
            await db.SaveChangesAsync(cancellationToken);
        }

        return await GetCartAsync(userId, cancellationToken);
    }

    // ---------- Shared ----------

    /// <summary>Most that can be ordered of a product with this stock.</summary>
    public static int Available(int stock) => Math.Clamp(stock, 0, ShopRules.MaxQuantityPerLine);

    /// <summary>The owner's shipping rule (placeholder defaults until set in admin Settings).</summary>
    public static async Task<ShippingRule> ShippingRuleAsync(IAppDbContext db, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(db);
        var settings = await db.AppSettings.AsNoTracking().FirstOrDefaultAsync(cancellationToken) ?? new AppSettings();
        return new ShippingRule(settings.ShopShippingPaise, settings.ShopFreeShippingFromPaise);
    }

    private IQueryable<ShopProduct> Visible(Guid astrologerId) =>
        db.ShopProducts.AsNoTracking().Where(p => p.AstrologerId == astrologerId && p.IsActive
            && db.ShopCategories.Any(c => c.Id == p.CategoryId && c.IsActive));

    private async Task<ShopProduct> PurchasableAsync(Guid productId, CancellationToken cancellationToken) =>
        await db.ShopProducts.AsNoTracking().FirstOrDefaultAsync(
            p => p.Id == productId && p.IsActive && db.ShopCategories.Any(c => c.Id == p.CategoryId && c.IsActive), cancellationToken)
        ?? throw new NotFoundException("Product");

    private static void EnsureQuantity(ShopProduct product, int quantity)
    {
        if (quantity > ShopRules.MaxQuantityPerLine)
        {
            throw new ConflictException("shop.quantity_limit", $"You can order at most {ShopRules.MaxQuantityPerLine} of one product.");
        }

        if (quantity > product.Stock)
        {
            throw new ConflictException("shop.insufficient_stock", "Not enough stock.",
                product.Stock == 0 ? "This product is sold out." : $"Only {product.Stock} left.");
        }
    }
}
