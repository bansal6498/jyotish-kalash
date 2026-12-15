using JyotishKalash.Domain.Astrologers;
using JyotishKalash.Domain.Shop;
using JyotishKalash.Domain.Users;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace JyotishKalash.Infrastructure.Persistence.Configurations;

internal sealed class ShopCategoryConfiguration : IEntityTypeConfiguration<ShopCategory>
{
    public void Configure(EntityTypeBuilder<ShopCategory> builder)
    {
        builder.Property(c => c.NameEn).HasMaxLength(100);
        builder.Property(c => c.NameHi).HasMaxLength(100);
        builder.Property(c => c.Slug).HasMaxLength(60).IsUnicode(false);
        builder.Property(c => c.ImageUrl).HasMaxLength(500);
        builder.HasIndex(c => new { c.AstrologerId, c.Slug }).IsUnique();
        builder.HasIndex(c => new { c.AstrologerId, c.SortOrder });
        builder.HasOne<Astrologer>().WithMany().HasForeignKey(c => c.AstrologerId).OnDelete(DeleteBehavior.Restrict);
    }
}

internal sealed class ShopProductConfiguration : IEntityTypeConfiguration<ShopProduct>
{
    public void Configure(EntityTypeBuilder<ShopProduct> builder)
    {
        builder.Property(p => p.NameEn).HasMaxLength(200);
        builder.Property(p => p.NameHi).HasMaxLength(200);
        builder.Property(p => p.DescriptionEn).HasMaxLength(4000);
        builder.Property(p => p.DescriptionHi).HasMaxLength(4000);
        builder.Property(p => p.BenefitsEn).HasMaxLength(4000);
        builder.Property(p => p.BenefitsHi).HasMaxLength(4000);
        builder.Property(p => p.Sku).HasMaxLength(40).IsUnicode(false);
        builder.Property(p => p.HsnCode).HasMaxLength(10).IsUnicode(false);
        builder.Property(p => p.CertificateInfo).HasMaxLength(1000);
        builder.Property(p => p.GstRatePercent).HasPrecision(5, 2);
        builder.Property(p => p.Stock).IsConcurrencyToken();
        builder.HasIndex(p => new { p.AstrologerId, p.Sku }).IsUnique();
        builder.HasIndex(p => new { p.CategoryId, p.IsActive, p.SortOrder });
        builder.HasOne<Astrologer>().WithMany().HasForeignKey(p => p.AstrologerId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<ShopCategory>().WithMany().HasForeignKey(p => p.CategoryId).OnDelete(DeleteBehavior.Restrict);
        builder.HasMany(p => p.Images).WithOne().HasForeignKey(i => i.ProductId).OnDelete(DeleteBehavior.Cascade);
        builder.Navigation(p => p.Images).AutoInclude(false);
    }
}

internal sealed class ShopProductImageConfiguration : IEntityTypeConfiguration<ShopProductImage>
{
    public void Configure(EntityTypeBuilder<ShopProductImage> builder)
    {
        builder.Property(i => i.Url).HasMaxLength(500);
        builder.HasIndex(i => new { i.ProductId, i.SortOrder });
    }
}

internal sealed class ShopCartItemConfiguration : IEntityTypeConfiguration<ShopCartItem>
{
    public void Configure(EntityTypeBuilder<ShopCartItem> builder)
    {
        builder.HasIndex(i => new { i.UserId, i.ProductId }).IsUnique();
        builder.HasOne<User>().WithMany().HasForeignKey(i => i.UserId).OnDelete(DeleteBehavior.Cascade);
        builder.HasOne<ShopProduct>().WithMany().HasForeignKey(i => i.ProductId).OnDelete(DeleteBehavior.Cascade);
    }
}

internal sealed class ShopOrderConfiguration : IEntityTypeConfiguration<ShopOrder>
{
    public void Configure(EntityTypeBuilder<ShopOrder> builder)
    {
        builder.Property(o => o.OrderNumber).HasMaxLength(12).IsUnicode(false);
        builder.Property(o => o.AddressSnapshotJson).HasMaxLength(2000);
        builder.Property(o => o.InvoiceNumber).HasMaxLength(30).IsUnicode(false);
        builder.Property(o => o.Courier).HasMaxLength(60);
        builder.Property(o => o.TrackingNumber).HasMaxLength(60);
        builder.Property(o => o.Notes).HasMaxLength(500);
        builder.Property(o => o.CancelReason).HasMaxLength(500);
        builder.Property(o => o.RowVersion).IsRowVersion();
        builder.HasIndex(o => o.OrderNumber).IsUnique();
        builder.HasIndex(o => new { o.UserId, o.CreatedAt });
        builder.HasIndex(o => new { o.AstrologerId, o.Status, o.CreatedAt });
        builder.HasIndex(o => new { o.Status, o.ExpiresAt });
        builder.HasOne<User>().WithMany().HasForeignKey(o => o.UserId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<Astrologer>().WithMany().HasForeignKey(o => o.AstrologerId).OnDelete(DeleteBehavior.Restrict);
        builder.HasMany(o => o.Items).WithOne().HasForeignKey(i => i.OrderId).OnDelete(DeleteBehavior.Cascade);
    }
}

internal sealed class ShopOrderItemConfiguration : IEntityTypeConfiguration<ShopOrderItem>
{
    public void Configure(EntityTypeBuilder<ShopOrderItem> builder)
    {
        builder.Property(i => i.NameEnSnapshot).HasMaxLength(200);
        builder.Property(i => i.NameHiSnapshot).HasMaxLength(200);
        builder.Property(i => i.SkuSnapshot).HasMaxLength(40).IsUnicode(false);
        builder.Property(i => i.HsnCodeSnapshot).HasMaxLength(10).IsUnicode(false);
        builder.Property(i => i.GstRatePercent).HasPrecision(5, 2);
        builder.HasOne<ShopProduct>().WithMany().HasForeignKey(i => i.ProductId).OnDelete(DeleteBehavior.Restrict);
    }
}
