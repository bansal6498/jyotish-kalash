using JyotishKalash.Application.Common;
using JyotishKalash.Application.Consultations;
using JyotishKalash.Domain.Consultations;
using JyotishKalash.Domain.Users;
using Microsoft.EntityFrameworkCore;

namespace JyotishKalash.Application.Users;

/// <summary>A saved pooja, consultation type or shop product.</summary>
/// <param name="Kind"><c>pooja</c>, <c>consultation</c> or <c>product</c>.</param>
/// <param name="ItemId">Id of the pooja, consultation type or product.</param>
/// <param name="NameEn">Name (English).</param>
/// <param name="NameHi">Name (Hindi).</param>
/// <param name="ImageUrl">Picture, if any (poojas and products).</param>
/// <param name="PricePaise">Price in paise; for a pooja the lowest place price.</param>
/// <param name="MrpPaise">List price in paise (products); equals the price otherwise.</param>
/// <param name="InStock">False for a sold-out product; true otherwise.</param>
/// <param name="DurationMinutes">Session length (consultations only).</param>
/// <param name="Mode"><c>audio</c> or <c>video</c> (consultations only).</param>
/// <param name="AddedAt">When it was saved.</param>
public sealed record WishlistItemDto(
    WishlistKind Kind, Guid ItemId, string NameEn, string NameHi, string? ImageUrl, long PricePaise, long MrpPaise, bool InStock,
    int? DurationMinutes, ConsultationMode? Mode, DateTimeOffset AddedAt);

/// <summary>A user's wishlist across poojas, consultations and the shop. Adding and removing are idempotent.</summary>
public sealed class WishlistService(IAppDbContext db, ConsultationScheduler scheduler)
{
    public const int MaxPerUser = 200;

    public async Task<IReadOnlyList<WishlistItemDto>> ListAsync(Guid userId, CancellationToken cancellationToken)
    {
        await CurrentUser.GetActiveAsync(db, userId, cancellationToken);
        var rows = await db.WishlistItems.AsNoTracking().Where(w => w.UserId == userId)
            .OrderByDescending(w => w.CreatedAt).ToListAsync(cancellationToken);
        if (rows.Count == 0)
        {
            return [];
        }

        var astrologer = await scheduler.GetPublicAstrologerAsync(cancellationToken);
        if (astrologer is null)
        {
            return [];
        }

        var added = rows.ToDictionary(r => (r.Kind, r.ItemId), r => r.CreatedAt);
        var ids = (WishlistKind kind) => rows.Where(r => r.Kind == kind).Select(r => r.ItemId).ToList();
        var items = new List<WishlistItemDto>();

        var poojaIds = ids(WishlistKind.Pooja);
        var poojas = await db.Poojas.AsNoTracking().Include(p => p.Places)
            .Where(p => poojaIds.Contains(p.Id) && p.AstrologerId == astrologer.Id && p.IsActive && p.Places.Any(pl => pl.IsActive))
            .ToListAsync(cancellationToken);
        items.AddRange(poojas.Select(p =>
        {
            var price = p.Places.Where(pl => pl.IsActive).Min(pl => pl.PricePaise ?? p.PricePaise);
            return new WishlistItemDto(WishlistKind.Pooja, p.Id, p.NameEn, p.NameHi, p.ImageUrl, price, price, true, null, null, added[(WishlistKind.Pooja, p.Id)]);
        }));

        var typeIds = ids(WishlistKind.Consultation);
        var types = await db.ConsultationTypes.AsNoTracking()
            .Where(t => typeIds.Contains(t.Id) && t.AstrologerId == astrologer.Id && t.IsActive)
            .ToListAsync(cancellationToken);
        items.AddRange(types.Select(t => new WishlistItemDto(
            WishlistKind.Consultation, t.Id, t.NameEn, t.NameHi, null, t.PricePaise, t.PricePaise, true, t.DurationMinutes, t.Mode, added[(WishlistKind.Consultation, t.Id)])));

        var productIds = ids(WishlistKind.Product);
        var products = await db.ShopProducts.AsNoTracking().Include(p => p.Images)
            .Where(p => productIds.Contains(p.Id) && p.AstrologerId == astrologer.Id && p.IsActive
                && db.ShopCategories.Any(c => c.Id == p.CategoryId && c.IsActive))
            .ToListAsync(cancellationToken);
        items.AddRange(products.Select(p => new WishlistItemDto(
            WishlistKind.Product, p.Id, p.NameEn, p.NameHi, p.Images.OrderBy(i => i.SortOrder).Select(i => i.Url).FirstOrDefault(),
            p.PricePaise, p.MrpPaise, p.Stock > 0, null, null, added[(WishlistKind.Product, p.Id)])));

        return items.OrderByDescending(i => i.AddedAt).ToList();
    }

    /// <summary>Saves an item. Saving it twice is fine.</summary>
    public async Task AddAsync(Guid userId, WishlistKind kind, Guid itemId, CancellationToken cancellationToken)
    {
        await CurrentUser.GetActiveAsync(db, userId, cancellationToken);
        if (await db.WishlistItems.AnyAsync(w => w.UserId == userId && w.Kind == kind && w.ItemId == itemId, cancellationToken))
        {
            return;
        }

        if (await db.WishlistItems.CountAsync(w => w.UserId == userId, cancellationToken) >= MaxPerUser)
        {
            throw new ConflictException("wishlist.limit_reached", $"A wishlist can hold at most {MaxPerUser} items.");
        }

        if (!await ExistsAsync(kind, itemId, cancellationToken))
        {
            throw new NotFoundException(kind.ToString());
        }

        db.WishlistItems.Add(new WishlistItem { UserId = userId, Kind = kind, ItemId = itemId });
        try
        {
            await db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException)
        {
            // A parallel request may have saved the same item first; that is the outcome asked for. Anything else is a real failure.
            if (!await RaceWonAsync(userId, kind, itemId, cancellationToken))
            {
                throw;
            }
        }
    }

    /// <summary>Removes an item. Removing one that is not saved is fine.</summary>
    public async Task RemoveAsync(Guid userId, WishlistKind kind, Guid itemId, CancellationToken cancellationToken)
    {
        await CurrentUser.GetActiveAsync(db, userId, cancellationToken);
        var rows = await db.WishlistItems.Where(w => w.UserId == userId && w.Kind == kind && w.ItemId == itemId).ToListAsync(cancellationToken);
        if (rows.Count == 0)
        {
            return;
        }

        db.WishlistItems.RemoveRange(rows);
        await db.SaveChangesAsync(cancellationToken);
    }

    private async Task<bool> RaceWonAsync(Guid userId, WishlistKind kind, Guid itemId, CancellationToken cancellationToken)
    {
        db.ClearChangeTracker();
        return await db.WishlistItems.AnyAsync(w => w.UserId == userId && w.Kind == kind && w.ItemId == itemId, cancellationToken);
    }

    private async Task<bool> ExistsAsync(WishlistKind kind, Guid itemId, CancellationToken cancellationToken)
    {
        var astrologer = await scheduler.GetPublicAstrologerAsync(cancellationToken);
        if (astrologer is null)
        {
            return false;
        }

        return kind switch
        {
            WishlistKind.Pooja => await db.Poojas.AnyAsync(
                p => p.Id == itemId && p.AstrologerId == astrologer.Id && p.IsActive && p.Places.Any(pl => pl.IsActive), cancellationToken),
            WishlistKind.Consultation => await db.ConsultationTypes.AnyAsync(
                t => t.Id == itemId && t.AstrologerId == astrologer.Id && t.IsActive, cancellationToken),
            _ => await db.ShopProducts.AnyAsync(
                p => p.Id == itemId && p.AstrologerId == astrologer.Id && p.IsActive
                    && db.ShopCategories.Any(c => c.Id == p.CategoryId && c.IsActive), cancellationToken),
        };
    }
}
