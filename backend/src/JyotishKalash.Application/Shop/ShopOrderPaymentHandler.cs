using JyotishKalash.Application.Common;
using JyotishKalash.Application.Notifications;
using JyotishKalash.Application.Payments;
using JyotishKalash.Domain.Auditing;
using JyotishKalash.Domain.Payments;
using JyotishKalash.Domain.Shop;
using Microsoft.EntityFrameworkCore;

namespace JyotishKalash.Application.Shop;

/// <summary>
/// Pays for a shop order through the 1.7 payment service. The amount is the total stored when the order was placed.
/// Stock is checked before paying and reduced only on capture, in one save with optimistic concurrency on
/// <see cref="ShopProduct.Stock"/>: of two buyers racing for the last unit, one is fulfilled and the other refunded.
/// A payment that arrives after the order expired is still honoured if the stock is there (stock is never held for
/// unpaid orders); a payment for an order the buyer or admin cancelled is refunded.
/// </summary>
public sealed class ShopOrderPaymentHandler(IAppDbContext db, IAuditLogger audit, INotificationEvents events, TimeProvider timeProvider)
    : IPaymentPurposeHandler
{
    private const int MaxAttempts = 5;

    public PaymentPurposeType PurposeType => PaymentPurposeType.ShopOrder;

    public async Task<PaymentQuote> QuoteAsync(Guid userId, Guid purposeId, CancellationToken cancellationToken)
    {
        var order = await db.ShopOrders.AsNoTracking().Include(o => o.Items).FirstOrDefaultAsync(o => o.Id == purposeId && o.UserId == userId, cancellationToken)
            ?? throw new NotFoundException("Order");
        if (order.Status != ShopOrderStatus.PendingPayment || order.ExpiresAt <= timeProvider.GetUtcNow())
        {
            throw new ConflictException("payment.not_payable", "This order can no longer be paid for. Please place it again.");
        }

        // Checked again here so a buyer is stopped before paying for something that has just sold out.
        var ids = order.Items.Select(i => i.ProductId).ToList();
        var stock = await db.ShopProducts.AsNoTracking().Where(p => ids.Contains(p.Id)).ToDictionaryAsync(p => p.Id, p => p.Stock, cancellationToken);
        if (order.Items.GroupBy(i => i.ProductId).Any(g => stock.GetValueOrDefault(g.Key) < g.Sum(i => i.Quantity)))
        {
            throw new ConflictException("shop.insufficient_stock", "Not enough stock.", "Something in this order has just sold out. Please update your cart.");
        }

        return new PaymentQuote(order.TotalPaise, $"Shop order {order.OrderNumber}");
    }

    public async Task<CaptureOutcome> OnCapturedAsync(Payment payment, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(payment);

        var paymentId = payment.Id;
        var invoiceNumber = payment.InvoiceNumber;
        var orderId = payment.PurposeId;
        for (var attempt = 1; ; attempt++)
        {
            db.ClearChangeTracker();
            var order = await db.ShopOrders.Include(o => o.Items).FirstOrDefaultAsync(o => o.Id == orderId, cancellationToken);
            if (order is null)
            {
                return CaptureOutcome.Refund("The order no longer exists.");
            }

            if (order.Status is ShopOrderStatus.Paid or ShopOrderStatus.Packed or ShopOrderStatus.Shipped or ShopOrderStatus.Delivered)
            {
                return order.PaymentId == paymentId ? CaptureOutcome.Done : CaptureOutcome.Refund("The order was already paid.");
            }

            if (order.Status is ShopOrderStatus.Cancelled or ShopOrderStatus.Refunded)
            {
                return CaptureOutcome.Refund("The order was cancelled before the payment arrived.");
            }

            var now = timeProvider.GetUtcNow();
            var wanted = order.Items.GroupBy(i => i.ProductId).ToDictionary(g => g.Key, g => g.Sum(i => i.Quantity));
            var ids = wanted.Keys.ToList();
            var products = await db.ShopProducts.Where(p => ids.Contains(p.Id)).ToDictionaryAsync(p => p.Id, cancellationToken);
            var missing = wanted.Where(w => !products.TryGetValue(w.Key, out var p) || p.Stock < w.Value).Select(w => w.Key).ToList();
            if (missing.Count > 0)
            {
                order.Status = ShopOrderStatus.Refunded;
                order.CancelledAt = now;
                order.CancelReason = "Sold out before the payment arrived. Your payment is being refunded.";
                audit.Record(ActorType.System, null, "shop_order.sold_out", nameof(ShopOrder), order.Id.ToString(), new { paymentId, products = missing });
                if (await TrySaveAsync(attempt, cancellationToken))
                {
                    await events.ShopOrderCancelledAsync(orderId, byAdmin: false, cancellationToken);
                    return CaptureOutcome.Refund("Sold out before the payment arrived.");
                }

                continue;
            }

            foreach (var (productId, quantity) in wanted)
            {
                products[productId].Stock -= quantity;
            }

            var late = order.Status == ShopOrderStatus.Expired || order.ExpiresAt <= now;
            order.Status = ShopOrderStatus.Paid;
            order.PaidAt = now;
            order.PaymentId = paymentId;
            order.InvoiceNumber = invoiceNumber;
            order.CancelledAt = null;
            order.CancelReason = null;

            // The bought products leave the cart.
            var cart = await db.ShopCartItems.Where(c => c.UserId == order.UserId && ids.Contains(c.ProductId)).ToListAsync(cancellationToken);
            db.ShopCartItems.RemoveRange(cart);

            audit.Record(ActorType.System, null, "shop_order.paid", nameof(ShopOrder), order.Id.ToString(), new { paymentId, order.OrderNumber, late });
            if (await TrySaveAsync(attempt, cancellationToken))
            {
                await events.ShopOrderPaidAsync(orderId, cancellationToken);
                return CaptureOutcome.Done;
            }
        }
    }

    /// <summary>Saves; on a concurrency conflict returns false so the caller reads again. Gives up (throws) after a few tries so the payment job retries later.</summary>
    private async Task<bool> TrySaveAsync(int attempt, CancellationToken cancellationToken)
    {
        try
        {
            await db.SaveChangesAsync(cancellationToken);
            return true;
        }
        catch (DbUpdateConcurrencyException) when (attempt < MaxAttempts)
        {
            return false;
        }
    }
}
