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
        builder.Property(s => s.InvoiceLegalName).HasMaxLength(200);
        builder.Property(s => s.InvoiceAddress).HasMaxLength(500);
        builder.Property(s => s.Gstin).HasMaxLength(15).IsUnicode(false);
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
        builder.Property(p => p.Country).HasMaxLength(100);
        builder.Property(p => p.FeatureCode).HasMaxLength(10).IsUnicode(false);
        builder.Property(p => p.TimeZoneId).HasMaxLength(64).IsUnicode(false);

        // Stored so a search sorts on plain numbers. Keep in step with Place.SearchTier.
        builder.Property(p => p.SearchTier).HasComputedColumnSql(
            """
            CAST(CASE
                WHEN [CountryCode] = 'IN' AND ([FeatureCode] = 'PPLC' OR [FeatureCode] LIKE 'PPLA%' OR [Population] >= 100000) THEN 0
                WHEN [FeatureCode] IN ('PPLC', 'PPLA', 'PPLA2') OR [Population] >= 100000 THEN 1
                ELSE 2 END AS tinyint)
            """,
            stored: true);

        // Prefix search: AsciiName LIKE 'q%'. Includes every column the search returns or sorts on, so it reads
        // only this index.
        builder.HasIndex(p => p.AsciiName)
            .IncludeProperties(p => new { p.SearchTier, p.Population, p.District, p.State, p.CountryCode, p.Country, p.Latitude, p.Longitude, p.TimeZoneId });
    }
}

internal sealed class ChartConfiguration : IEntityTypeConfiguration<Domain.Astrology.Chart>
{
    public void Configure(EntityTypeBuilder<Domain.Astrology.Chart> builder)
    {
        builder.Property(c => c.Provider).HasMaxLength(40);
        builder.Property(c => c.InputHash).HasMaxLength(64).IsUnicode(false);
        builder.Property(c => c.ResultJson).IsGzipJson();
        builder.Property(c => c.RawJson).IsGzipJson();
        builder.HasIndex(c => c.BirthProfileId).IsUnique();

        // Deleting a birth profile (or the account) removes its chart.
        builder.HasOne<Domain.Users.BirthProfile>().WithMany().HasForeignKey(c => c.BirthProfileId).OnDelete(DeleteBehavior.Cascade);
    }
}

internal sealed class MatchReportConfiguration : IEntityTypeConfiguration<Domain.Astrology.MatchReport>
{
    public void Configure(EntityTypeBuilder<Domain.Astrology.MatchReport> builder)
    {
        builder.Property(m => m.BoyName).HasMaxLength(100);
        builder.Property(m => m.GirlName).HasMaxLength(100);
        builder.Property(m => m.Provider).HasMaxLength(40);
        builder.Property(m => m.ResultJson).IsGzipJson();
        builder.Property(m => m.RawJson).IsGzipJson();
        builder.HasIndex(m => new { m.UserId, m.CreatedAt });
        builder.HasOne<Domain.Users.User>().WithMany().HasForeignKey(m => m.UserId).OnDelete(DeleteBehavior.Cascade);
    }
}

internal sealed class PanchangCacheConfiguration : IEntityTypeConfiguration<Domain.Astrology.PanchangCache>
{
    public void Configure(EntityTypeBuilder<Domain.Astrology.PanchangCache> builder)
    {
        builder.ToTable("PanchangCache");
        builder.Property(p => p.PlaceKey).HasMaxLength(100).IsUnicode(false);
        builder.Property(p => p.Provider).HasMaxLength(40);
        builder.Property(p => p.ResultJson).IsGzipJson();
        builder.Property(p => p.RawJson).IsGzipJson();
        builder.HasIndex(p => new { p.DateLocal, p.PlaceKey, p.Provider }).IsUnique();
    }
}

internal sealed class TransitTableCacheConfiguration : IEntityTypeConfiguration<Domain.Astrology.TransitTableCache>
{
    public void Configure(EntityTypeBuilder<Domain.Astrology.TransitTableCache> builder)
    {
        builder.ToTable("TransitTables");
        builder.Property(t => t.Planet).HasConversion<string>().HasMaxLength(20);
        builder.Property(t => t.Provider).HasMaxLength(40);
        builder.Property(t => t.Ayanamsa).HasMaxLength(40);
        builder.Property(t => t.ResultJson).IsGzipJson();
        builder.Property(t => t.RawJson).IsGzipJson();
        builder.HasIndex(t => new { t.Planet, t.Provider }).IsUnique();
    }
}

internal sealed class SkySnapshotCacheConfiguration : IEntityTypeConfiguration<Domain.Astrology.SkySnapshotCache>
{
    public void Configure(EntityTypeBuilder<Domain.Astrology.SkySnapshotCache> builder)
    {
        builder.ToTable("SkySnapshots");
        builder.Property(s => s.PlaceKey).HasMaxLength(100).IsUnicode(false);
        builder.Property(s => s.Ayanamsa).HasMaxLength(40);
        builder.Property(s => s.Provider).HasMaxLength(40);
        builder.Property(s => s.LastError).HasMaxLength(400);
        builder.Property(s => s.ResultJson).IsGzipJson();
        builder.Property(s => s.RawJson).IsGzipJson();
        builder.HasIndex(s => new { s.DateLocal, s.PlaceKey, s.Ayanamsa, s.Provider }).IsUnique();
    }
}

internal sealed class HoroscopeConfiguration : IEntityTypeConfiguration<Domain.Astrology.Horoscope>
{
    public void Configure(EntityTypeBuilder<Domain.Astrology.Horoscope> builder)
    {
        // Generated yearly texts run past 4,000 characters; typed ones are still limited by the request validator.
        builder.Property(h => h.TextEn);
        builder.Property(h => h.TextHi);
        builder.Property(h => h.FactSheetJson).IsOptionalGzipJson();
        builder.Property(h => h.GenerationJson).IsOptionalGzipJson();
        builder.HasIndex(h => new { h.AstrologerId, h.Date, h.Period, h.Sign }).IsUnique();
        builder.HasIndex(h => new { h.Status, h.Period });
        builder.HasOne<Astrologer>().WithMany().HasForeignKey(h => h.AstrologerId).OnDelete(DeleteBehavior.Restrict);
        builder.Property(h => h.RowVersion).IsRowVersion();
    }
}

internal sealed class HoroscopeVersionConfiguration : IEntityTypeConfiguration<Domain.Astrology.HoroscopeVersion>
{
    public void Configure(EntityTypeBuilder<Domain.Astrology.HoroscopeVersion> builder)
    {
        builder.Property(v => v.TextEn);
        builder.Property(v => v.TextHi);
        builder.Property(v => v.GenerationJson).IsOptionalGzipJson();
        builder.HasIndex(v => new { v.HoroscopeId, v.Number }).IsUnique();
        builder.HasOne<Domain.Astrology.Horoscope>().WithMany().HasForeignKey(v => v.HoroscopeId).OnDelete(DeleteBehavior.Cascade);
    }
}
