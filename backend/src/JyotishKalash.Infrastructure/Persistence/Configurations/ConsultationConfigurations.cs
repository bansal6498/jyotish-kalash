using JyotishKalash.Domain.Astrologers;
using JyotishKalash.Domain.Consultations;
using JyotishKalash.Domain.Users;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace JyotishKalash.Infrastructure.Persistence.Configurations;

internal sealed class ConsultationTypeConfiguration : IEntityTypeConfiguration<ConsultationType>
{
    public void Configure(EntityTypeBuilder<ConsultationType> builder)
    {
        builder.Property(t => t.NameEn).HasMaxLength(100);
        builder.Property(t => t.NameHi).HasMaxLength(100);
        builder.HasIndex(t => new { t.AstrologerId, t.IsActive, t.SortOrder });
        builder.HasQueryFilter(t => !t.IsDeleted);
        builder.HasOne<Astrologer>().WithMany().HasForeignKey(t => t.AstrologerId).OnDelete(DeleteBehavior.Restrict);
    }
}

internal sealed class AvailabilityRuleConfiguration : IEntityTypeConfiguration<AvailabilityRule>
{
    public void Configure(EntityTypeBuilder<AvailabilityRule> builder)
    {
        builder.Property(r => r.DayOfWeek).HasMaxLength(10);
        builder.HasIndex(r => new { r.AstrologerId, r.DayOfWeek });
        builder.HasOne<Astrologer>().WithMany().HasForeignKey(r => r.AstrologerId).OnDelete(DeleteBehavior.Restrict);
    }
}

internal sealed class BlockedPeriodConfiguration : IEntityTypeConfiguration<BlockedPeriod>
{
    public void Configure(EntityTypeBuilder<BlockedPeriod> builder)
    {
        builder.Property(b => b.Reason).HasMaxLength(200);
        builder.HasIndex(b => new { b.AstrologerId, b.StartAt, b.EndAt });
        builder.HasOne<Astrologer>().WithMany().HasForeignKey(b => b.AstrologerId).OnDelete(DeleteBehavior.Restrict);
    }
}

internal sealed class BookingSettingsConfiguration : IEntityTypeConfiguration<BookingSettings>
{
    public void Configure(EntityTypeBuilder<BookingSettings> builder)
    {
        builder.ToTable("BookingSettings");
        builder.HasIndex(s => s.AstrologerId).IsUnique();
        builder.HasOne<Astrologer>().WithMany().HasForeignKey(s => s.AstrologerId).OnDelete(DeleteBehavior.Restrict);
    }
}

internal sealed class ConsultationBookingConfiguration : IEntityTypeConfiguration<ConsultationBooking>
{
    public void Configure(EntityTypeBuilder<ConsultationBooking> builder)
    {
        builder.Property(b => b.BookingNumber).HasMaxLength(12).IsUnicode(false);
        builder.Property(b => b.Question).HasMaxLength(1000);
        builder.Property(b => b.MeetLink).HasMaxLength(200).IsUnicode(false);
        builder.Property(b => b.CancelReason).HasMaxLength(500);
        builder.Property(b => b.CancelledBy).HasMaxLength(10).IsUnicode(false);
        builder.Property(b => b.AdminNotes).HasMaxLength(2000);

        builder.HasIndex(b => b.BookingNumber).IsUnique();
        builder.HasIndex(b => new { b.UserId, b.StartAt });
        builder.HasIndex(b => new { b.AstrologerId, b.StartAt, b.EndAt }, "IX_ConsultationBookings_Astrologer_Time");
        builder.HasIndex(b => new { b.Status, b.HoldExpiresAt });

        // Last line of defence against double booking: one active booking per astrologer and start time.
        // (Overlaps of different lengths are prevented by the per-astrologer lock in SqlScheduleLock.)
        builder.HasIndex(b => new { b.AstrologerId, b.StartAt }, "UX_ConsultationBookings_Astrologer_Start_Active")
            .IsUnique()
            .HasFilter("[Status] IN ('PendingPayment', 'Confirmed')");

        builder.HasOne<User>().WithMany().HasForeignKey(b => b.UserId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<Astrologer>().WithMany().HasForeignKey(b => b.AstrologerId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<ConsultationType>().WithMany().HasForeignKey(b => b.ConsultationTypeId).OnDelete(DeleteBehavior.Restrict);

        // Deleting a birth profile keeps the booking; BirthProfileService clears the reference first.
        builder.HasOne<BirthProfile>().WithMany().HasForeignKey(b => b.BirthProfileId).OnDelete(DeleteBehavior.ClientSetNull);
    }
}
