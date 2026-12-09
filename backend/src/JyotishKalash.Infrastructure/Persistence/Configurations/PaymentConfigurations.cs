using JyotishKalash.Domain.Payments;
using JyotishKalash.Domain.Users;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace JyotishKalash.Infrastructure.Persistence.Configurations;

internal sealed class PaymentConfiguration : IEntityTypeConfiguration<Payment>
{
    public void Configure(EntityTypeBuilder<Payment> builder)
    {
        builder.Property(p => p.Currency).HasMaxLength(3).IsUnicode(false);
        builder.Property(p => p.Description).HasMaxLength(200);
        builder.Property(p => p.RazorpayOrderId).HasMaxLength(40).IsUnicode(false);
        builder.Property(p => p.RazorpayPaymentId).HasMaxLength(40).IsUnicode(false);
        builder.Property(p => p.Method).HasMaxLength(20).IsUnicode(false);
        builder.Property(p => p.FailureReason).HasMaxLength(500);
        builder.Property(p => p.InvoiceNumber).HasMaxLength(30).IsUnicode(false);
        builder.Property(p => p.RowVersion).IsRowVersion();
        builder.HasIndex(p => p.RazorpayOrderId).IsUnique();
        builder.HasIndex(p => p.RazorpayPaymentId);
        builder.HasIndex(p => p.InvoiceNumber).IsUnique().HasFilter("[InvoiceNumber] IS NOT NULL");
        builder.HasIndex(p => new { p.PurposeType, p.PurposeId });
        builder.HasIndex(p => new { p.UserId, p.CreatedAt });
        builder.HasIndex(p => new { p.Status, p.CreatedAt });
        builder.HasOne<User>().WithMany().HasForeignKey(p => p.UserId).OnDelete(DeleteBehavior.Restrict);
        builder.HasMany(p => p.Refunds).WithOne().HasForeignKey(r => r.PaymentId).OnDelete(DeleteBehavior.Restrict);
    }
}

internal sealed class RefundConfiguration : IEntityTypeConfiguration<Refund>
{
    public void Configure(EntityTypeBuilder<Refund> builder)
    {
        builder.Property(r => r.RazorpayRefundId).HasMaxLength(40).IsUnicode(false);
        builder.Property(r => r.Reason).HasMaxLength(500);
        builder.Property(r => r.Error).HasMaxLength(500);
        builder.HasIndex(r => r.RazorpayRefundId).IsUnique().HasFilter("[RazorpayRefundId] IS NOT NULL");
        builder.HasIndex(r => new { r.Status, r.CreatedAt });
    }
}

internal sealed class WebhookEventConfiguration : IEntityTypeConfiguration<WebhookEvent>
{
    public void Configure(EntityTypeBuilder<WebhookEvent> builder)
    {
        builder.Property(e => e.Provider).HasMaxLength(20).IsUnicode(false);
        builder.Property(e => e.EventId).HasMaxLength(100).IsUnicode(false);
        builder.Property(e => e.EventType).HasMaxLength(50).IsUnicode(false);
        builder.Property(e => e.Error).HasMaxLength(1000);
        builder.HasIndex(e => new { e.Provider, e.EventId }).IsUnique();
        builder.HasIndex(e => new { e.ProcessedAt, e.ReceivedAt });
    }
}

internal sealed class InvoiceSequenceConfiguration : IEntityTypeConfiguration<InvoiceSequence>
{
    public void Configure(EntityTypeBuilder<InvoiceSequence> builder)
    {
        builder.HasKey(s => s.FinancialYear);
        builder.Property(s => s.FinancialYear).HasMaxLength(7).IsUnicode(false);
    }
}
