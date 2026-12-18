using JyotishKalash.Domain.Users;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace JyotishKalash.Infrastructure.Persistence.Configurations;

internal sealed class UserConfiguration : IEntityTypeConfiguration<User>
{
    public void Configure(EntityTypeBuilder<User> builder)
    {
        builder.Property(u => u.PhoneNumber).HasMaxLength(16).IsUnicode(false);
        builder.Property(u => u.FirebaseUid).HasMaxLength(128).IsUnicode(false);
        builder.Property(u => u.Name).HasMaxLength(100);
        builder.Property(u => u.Email).HasMaxLength(256);
        builder.Property(u => u.PreferredLanguage).HasMaxLength(2);
        builder.Property(u => u.PhotoUrl).HasMaxLength(500);

        // One live account per phone; soft-deleted rows keep their (later anonymised) number out of the way.
        builder.HasIndex(u => u.PhoneNumber).IsUnique().HasFilter("[IsDeleted] = 0");
        builder.HasIndex(u => u.CreatedAt);
        builder.HasQueryFilter(u => !u.IsDeleted);

        builder.HasMany(u => u.BirthProfiles).WithOne().HasForeignKey(p => p.UserId).OnDelete(DeleteBehavior.Cascade);
        builder.HasMany(u => u.Addresses).WithOne().HasForeignKey(a => a.UserId).OnDelete(DeleteBehavior.Cascade);
    }
}

internal sealed class BirthProfileConfiguration : IEntityTypeConfiguration<BirthProfile>
{
    public void Configure(EntityTypeBuilder<BirthProfile> builder)
    {
        builder.Property(p => p.Label).HasMaxLength(50);
        builder.Property(p => p.Name).HasMaxLength(100);
        builder.Property(p => p.PlaceName).HasMaxLength(200);
        builder.Property(p => p.TimeZoneId).HasMaxLength(64).IsUnicode(false);
        // "Exactly one primary" is enforced in BirthProfileService (no filtered unique index: EF may apply the
        // flag swap in an order that would transiently violate it within one SaveChanges).
        builder.HasIndex(p => p.UserId);
    }
}

internal sealed class AddressConfiguration : IEntityTypeConfiguration<Address>
{
    public void Configure(EntityTypeBuilder<Address> builder)
    {
        builder.Property(a => a.Name).HasMaxLength(100);
        builder.Property(a => a.Phone).HasMaxLength(16).IsUnicode(false);
        builder.Property(a => a.Line1).HasMaxLength(200);
        builder.Property(a => a.Line2).HasMaxLength(200);
        builder.Property(a => a.City).HasMaxLength(100);
        builder.Property(a => a.State).HasMaxLength(100);
        builder.Property(a => a.Pincode).HasMaxLength(6).IsUnicode(false);
        builder.Property(a => a.Landmark).HasMaxLength(200);
        builder.HasIndex(a => a.UserId);
    }
}

internal sealed class WishlistItemConfiguration : IEntityTypeConfiguration<WishlistItem>
{
    public void Configure(EntityTypeBuilder<WishlistItem> builder)
    {
        builder.HasIndex(w => new { w.UserId, w.Kind, w.ItemId }).IsUnique();
        builder.HasOne<User>().WithMany().HasForeignKey(w => w.UserId).OnDelete(DeleteBehavior.Cascade);
    }
}
