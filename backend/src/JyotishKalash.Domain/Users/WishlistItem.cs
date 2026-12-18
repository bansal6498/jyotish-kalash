using JyotishKalash.Domain.Common;

namespace JyotishKalash.Domain.Users;

/// <summary>What a wishlist entry points at.</summary>
public enum WishlistKind
{
    Pooja,
    Consultation,
    Product,
}

/// <summary>
/// An item a user saved for later. The target is polymorphic (<see cref="Kind"/> + <see cref="ItemId"/>), so there is no
/// foreign key to it; entries whose target is no longer on sale are simply not shown. One row per (user, kind, item).
/// </summary>
public sealed class WishlistItem : Entity
{
    public Guid UserId { get; set; }

    public WishlistKind Kind { get; set; }

    public Guid ItemId { get; set; }
}
