using JyotishKalash.Domain.Admins;
using JyotishKalash.Domain.Astrologers;
using JyotishKalash.Domain.Auditing;
using JyotishKalash.Domain.Auth;
using JyotishKalash.Domain.Places;
using JyotishKalash.Domain.Settings;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace JyotishKalash.Infrastructure.Persistence.Configurations;

internal sealed class AstrologerConfiguration : IEntityTypeConfiguration<Astrologer>
{
    public void Configure(EntityTypeBuilder<Astrologer> builder)
    {
        builder.Property(a => a.DisplayNameEn).HasMaxLength(100);
        builder.Property(a => a.DisplayNameHi).HasMaxLength(100);
        builder.Property(a => a.BioEn).HasMaxLength(4000);
        builder.Property(a => a.BioHi).HasMaxLength(4000);
        builder.Property(a => a.PhotoUrl).HasMaxLength(500);
    }
}

internal sealed class AdminUserConfiguration : IEntityTypeConfiguration<AdminUser>
{
    public void Configure(EntityTypeBuilder<AdminUser> builder)
    {
        builder.Property(a => a.Name).HasMaxLength(100);
        builder.Property(a => a.Email).HasMaxLength(256);
        builder.Property(a => a.PasswordHash).HasMaxLength(512).IsUnicode(false);
        builder.HasIndex(a => a.Email).IsUnique();
        builder.HasOne<Astrologer>().WithMany().HasForeignKey(a => a.AstrologerId).OnDelete(DeleteBehavior.Restrict);
    }
}

internal sealed class RefreshTokenConfiguration : IEntityTypeConfiguration<RefreshToken>
{
    public void Configure(EntityTypeBuilder<RefreshToken> builder)
    {
        builder.Property(t => t.TokenHash).HasMaxLength(64).IsUnicode(false);
        builder.HasIndex(t => t.TokenHash).IsUnique();
        builder.HasIndex(t => new { t.OwnerType, t.OwnerId });
        builder.HasIndex(t => t.FamilyId);
    }
}

internal sealed class AuditLogConfiguration : IEntityTypeConfiguration<AuditLog>
{
    public void Configure(EntityTypeBuilder<AuditLog> builder)
    {
        builder.Property(a => a.Action).HasMaxLength(100);
        builder.Property(a => a.EntityType).HasMaxLength(100);
        builder.Property(a => a.EntityId).HasMaxLength(100);
        builder.HasIndex(a => new { a.EntityType, a.EntityId });
        builder.HasIndex(a => a.CreatedAt);
        builder.HasIndex(a => a.Action);
        builder.HasIndex(a => a.ActorId);
    }
}

internal sealed class AppSettingsConfiguration : IEntityTypeConfiguration<AppSettings>
{
    public void Configure(EntityTypeBuilder<AppSettings> builder)
    {
        builder.ToTable("AppSettings");
        builder.Property(s => s.SupportPhone).HasMaxLength(16).IsUnicode(false);
        builder.Property(s => s.SupportEmail).HasMaxLength(256);
        builder.Property(s => s.SupportWhatsApp).HasMaxLength(16).IsUnicode(false);
        builder.Property(s => s.PlayStoreUrl).HasMaxLength(500);
        builder.Property(s => s.WebsiteUrl).HasMaxLength(500);
        builder.Property(s => s.PrivacyPolicyUrl).HasMaxLength(500);
        builder.Property(s => s.TermsUrl).HasMaxLength(500);
        builder.Property(s => s.MaintenanceMessageEn).HasMaxLength(500);
        builder.Property(s => s.MaintenanceMessageHi).HasMaxLength(500);
        builder.Property(s => s.MinAppVersion).HasMaxLength(20).IsUnicode(false);
    }
}

internal sealed class PlaceConfiguration : IEntityTypeConfiguration<Place>
{
    public void Configure(EntityTypeBuilder<Place> builder)
    {
        builder.Property(p => p.Id).ValueGeneratedNever();
        builder.Property(p => p.Name).HasMaxLength(200);
        builder.Property(p => p.AsciiName).HasMaxLength(200);
        builder.Property(p => p.District).HasMaxLength(100);
        builder.Property(p => p.State).HasMaxLength(100);
        builder.Property(p => p.CountryCode).HasMaxLength(2).IsUnicode(false);
        builder.Property(p => p.FeatureCode).HasMaxLength(10).IsUnicode(false);
        builder.Property(p => p.TimeZoneId).HasMaxLength(64).IsUnicode(false);

        // Prefix search: AsciiName LIKE 'q%'. Includes the columns returned/ordered on to avoid lookups.
        builder.HasIndex(p => p.AsciiName)
            .IncludeProperties(p => new { p.District, p.State, p.Population, p.FeatureCode, p.Latitude, p.Longitude, p.TimeZoneId, p.CountryCode });
    }
}
