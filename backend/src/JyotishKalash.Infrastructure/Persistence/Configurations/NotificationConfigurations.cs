using JyotishKalash.Domain.Notifications;
using JyotishKalash.Domain.Users;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace JyotishKalash.Infrastructure.Persistence.Configurations;

internal sealed class DeviceTokenConfiguration : IEntityTypeConfiguration<DeviceToken>
{
    public void Configure(EntityTypeBuilder<DeviceToken> builder)
    {
        builder.Property(d => d.Token).HasMaxLength(512).IsUnicode(false);
        builder.Property(d => d.AppVersion).HasMaxLength(20).IsUnicode(false);
        builder.HasIndex(d => d.Token).IsUnique();
        builder.HasIndex(d => d.UserId);
        builder.HasOne<User>().WithMany().HasForeignKey(d => d.UserId).OnDelete(DeleteBehavior.Cascade);
    }
}

internal sealed class NotificationConfiguration : IEntityTypeConfiguration<Notification>
{
    public void Configure(EntityTypeBuilder<Notification> builder)
    {
        builder.Property(n => n.TitleEn).HasMaxLength(100);
        builder.Property(n => n.TitleHi).HasMaxLength(200);
        builder.Property(n => n.BodyEn).HasMaxLength(500);
        builder.Property(n => n.BodyHi).HasMaxLength(1000);
        builder.Property(n => n.DedupeKey).HasMaxLength(120).IsUnicode(false);
        builder.HasIndex(n => new { n.UserId, n.SentAt });
        builder.HasIndex(n => new { n.UserId, n.ReadAt });
        builder.HasIndex(n => new { n.UserId, n.DedupeKey }).IsUnique().HasFilter("[DedupeKey] IS NOT NULL");
        builder.HasIndex(n => n.AnnouncementId);
        builder.HasOne<User>().WithMany().HasForeignKey(n => n.UserId).OnDelete(DeleteBehavior.Cascade);
    }
}

internal sealed class NotificationPreferenceConfiguration : IEntityTypeConfiguration<NotificationPreference>
{
    public void Configure(EntityTypeBuilder<NotificationPreference> builder)
    {
        builder.HasIndex(p => p.UserId).IsUnique();
        builder.HasOne<User>().WithMany().HasForeignKey(p => p.UserId).OnDelete(DeleteBehavior.Cascade);
    }
}

internal sealed class AnnouncementConfiguration : IEntityTypeConfiguration<Announcement>
{
    public void Configure(EntityTypeBuilder<Announcement> builder)
    {
        builder.Property(a => a.TitleEn).HasMaxLength(100);
        builder.Property(a => a.TitleHi).HasMaxLength(200);
        builder.Property(a => a.BodyEn).HasMaxLength(500);
        builder.Property(a => a.BodyHi).HasMaxLength(1000);
        builder.HasIndex(a => a.SentAt);
    }
}
