using JyotishKalash.Domain.Astrologers;
using JyotishKalash.Domain.Payments;
using JyotishKalash.Domain.Poojas;
using JyotishKalash.Domain.Users;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace JyotishKalash.Infrastructure.Persistence.Configurations;

internal sealed class PoojaConfiguration : IEntityTypeConfiguration<Pooja>
{
    public void Configure(EntityTypeBuilder<Pooja> builder)
    {
        builder.Property(p => p.NameEn).HasMaxLength(200);
        builder.Property(p => p.NameHi).HasMaxLength(200);
        builder.Property(p => p.DescriptionEn).HasMaxLength(4000);
        builder.Property(p => p.DescriptionHi).HasMaxLength(4000);
        builder.Property(p => p.BenefitsEn).HasMaxLength(4000);
        builder.Property(p => p.BenefitsHi).HasMaxLength(4000);
        builder.Property(p => p.ImageUrl).HasMaxLength(500);
        builder.Property(p => p.DurationEn).HasMaxLength(60);
        builder.Property(p => p.DurationHi).HasMaxLength(60);
        builder.HasIndex(p => new { p.AstrologerId, p.IsActive, p.SortOrder });
        builder.HasOne<Astrologer>().WithMany().HasForeignKey(p => p.AstrologerId).OnDelete(DeleteBehavior.Restrict);
        builder.HasMany(p => p.Places).WithOne().HasForeignKey(pl => pl.PoojaId).OnDelete(DeleteBehavior.Cascade);
    }
}

internal sealed class PoojaPlaceConfiguration : IEntityTypeConfiguration<PoojaPlace>
{
    public void Configure(EntityTypeBuilder<PoojaPlace> builder)
    {
        builder.Property(p => p.NameEn).HasMaxLength(150);
        builder.Property(p => p.NameHi).HasMaxLength(150);
        builder.HasIndex(p => new { p.PoojaId, p.SortOrder });
    }
}

internal sealed class PoojaBookingConfiguration : IEntityTypeConfiguration<PoojaBooking>
{
    public void Configure(EntityTypeBuilder<PoojaBooking> builder)
    {
        builder.Property(b => b.BookingNumber).HasMaxLength(12).IsUnicode(false);
        builder.Property(b => b.PoojaNameEnSnapshot).HasMaxLength(200);
        builder.Property(b => b.PoojaNameHiSnapshot).HasMaxLength(200);
        builder.Property(b => b.PlaceNameEnSnapshot).HasMaxLength(150);
        builder.Property(b => b.PlaceNameHiSnapshot).HasMaxLength(150);
        builder.Property(b => b.ParticipantsJson).HasMaxLength(16000);
        builder.Property(b => b.SankalpText).HasMaxLength(500);
        builder.Property(b => b.MuhuratText).HasMaxLength(100);
        builder.Property(b => b.AdminNotes).HasMaxLength(2000);
        builder.Property(b => b.CancelReason).HasMaxLength(500);
        builder.Property(b => b.CompletionOverrideReason).HasMaxLength(500);
        builder.Property(b => b.RowVersion).IsRowVersion();
        builder.Ignore(b => b.BalancePaise);
        builder.Ignore(b => b.IsFullyPaid);
        builder.Ignore(b => b.IsActivePaid);
        builder.HasIndex(b => b.BookingNumber).IsUnique();
        builder.HasIndex(b => new { b.UserId, b.CreatedAt });
        builder.HasIndex(b => new { b.AstrologerId, b.Status, b.PoojaDate });
        builder.HasIndex(b => new { b.Status, b.ExpiresAt });
        builder.HasOne<User>().WithMany().HasForeignKey(b => b.UserId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<Astrologer>().WithMany().HasForeignKey(b => b.AstrologerId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<Pooja>().WithMany().HasForeignKey(b => b.PoojaId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<PoojaPlace>().WithMany().HasForeignKey(b => b.PlaceId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<PoojaBooking>().WithMany().HasForeignKey(b => b.RebookedFromId).OnDelete(DeleteBehavior.NoAction);
        builder.HasMany(b => b.Payments).WithOne().HasForeignKey(p => p.BookingId).OnDelete(DeleteBehavior.Cascade);
        builder.Navigation(b => b.Payments).AutoInclude(false);
    }
}

internal sealed class PoojaBookingPaymentConfiguration : IEntityTypeConfiguration<PoojaBookingPayment>
{
    public void Configure(EntityTypeBuilder<PoojaBookingPayment> builder)
    {
        builder.HasIndex(p => p.PaymentId).IsUnique();
        builder.HasOne<Payment>().WithMany().HasForeignKey(p => p.PaymentId).OnDelete(DeleteBehavior.Restrict);
    }
}
