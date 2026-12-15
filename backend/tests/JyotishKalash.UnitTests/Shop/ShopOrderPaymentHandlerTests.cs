using JyotishKalash.Application.Common;
using JyotishKalash.Application.Shop;
using JyotishKalash.Domain.Astrologers;
using JyotishKalash.Domain.Payments;
using JyotishKalash.Domain.Shop;
using JyotishKalash.Domain.Users;
using JyotishKalash.Infrastructure.Persistence;
using JyotishKalash.UnitTests.Notifications;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Time.Testing;

namespace JyotishKalash.UnitTests.Shop;

public sealed class ShopOrderPaymentHandlerTests
{
    private readonly CancellationToken _ct = TestContext.Current.CancellationToken;
    private readonly FakeTimeProvider _clock = TestDb.Clock();
    private readonly AppDbContext _db;
    private readonly RecordingEvents _events = new();
    private readonly ShopOrderPaymentHandler _handler;
    private readonly Guid _astrologerId;
    private readonly Guid _userId;
    private readonly ShopProduct _product;

    public ShopOrderPaymentHandlerTests()
    {
        _db = TestDb.Create(_clock);
        var astrologer = new Astrologer { DisplayNameEn = "Pt. Sharma", DisplayNameHi = "पं. शर्मा", Languages = ["hi"] };
        _db.Astrologers.Add(astrologer);
        _astrologerId = astrologer.Id;
        var user = new User { PhoneNumber = "+919800000001", FirebaseUid = "uid1", Name = "Asha" };
        _db.Users.Add(user);
        _userId = user.Id;
        var category = new ShopCategory { AstrologerId = _astrologerId, NameEn = "Gemstones", NameHi = "रत्न", Slug = "gemstones" };
        _db.ShopCategories.Add(category);
        _product = new ShopProduct
        {
            AstrologerId = _astrologerId, CategoryId = category.Id, NameEn = "Yellow Sapphire", NameHi = "पुखराज", Sku = "YS-1",
            PricePaise = 5150_00, MrpPaise = 6000_00, GstRatePercent = 3, Stock = 2,
        };
        _db.ShopProducts.Add(_product);
        _db.SaveChanges();
        _handler = new ShopOrderPaymentHandler(_db, new AuditLogger(_db, _clock), _events, _clock);
    }

    private ShopOrder Order(int quantity, ShopOrderStatus status = ShopOrderStatus.PendingPayment)
    {
        var order = new ShopOrder
        {
            AstrologerId = _astrologerId, UserId = _userId, OrderNumber = "S-" + Guid.NewGuid().ToString("N")[..6].ToUpperInvariant(),
            AddressSnapshotJson = "{}", SubtotalPaise = _product.PricePaise * quantity, TotalPaise = _product.PricePaise * quantity,
            Status = status, ExpiresAt = _clock.GetUtcNow().AddMinutes(30),
        };
        order.Items.Add(new ShopOrderItem
        {
            OrderId = order.Id, ProductId = _product.Id, NameEnSnapshot = _product.NameEn, NameHiSnapshot = _product.NameHi, SkuSnapshot = _product.Sku,
            PricePaise = _product.PricePaise, Quantity = quantity, GstRatePercent = 3,
        });
        _db.ShopOrders.Add(order);
        _db.SaveChanges();
        return order;
    }

    private static Payment PaymentFor(ShopOrder order) => new()
    {
        PurposeType = PaymentPurposeType.ShopOrder, PurposeId = order.Id, UserId = order.UserId, AmountPaise = order.TotalPaise,
        Description = "Shop order", RazorpayOrderId = "order_" + Guid.NewGuid().ToString("N")[..10], InvoiceNumber = "JK/2026-27/000001",
        Status = PaymentStatus.Captured,
    };

    private async Task<(ShopOrder Order, int Stock)> ReadAsync(Guid orderId)
    {
        _db.ClearChangeTracker();
        var order = await _db.ShopOrders.AsNoTracking().FirstAsync(o => o.Id == orderId, _ct);
        var stock = await _db.ShopProducts.AsNoTracking().Where(p => p.Id == _product.Id).Select(p => p.Stock).FirstAsync(_ct);
        return (order, stock);
    }

    [Fact]
    public async Task Quote_is_the_stored_total_and_refuses_expired_or_sold_out_orders()
    {
        var order = Order(1);
        var quote = await _handler.QuoteAsync(_userId, order.Id, _ct);
        Assert.Equal(order.TotalPaise, quote.AmountPaise);

        var tooMany = Order(3);
        var soldOut = await Assert.ThrowsAsync<ConflictException>(() => _handler.QuoteAsync(_userId, tooMany.Id, _ct));
        Assert.Equal("shop.insufficient_stock", soldOut.Code);

        await Assert.ThrowsAsync<NotFoundException>(() => _handler.QuoteAsync(Guid.NewGuid(), order.Id, _ct));

        _clock.Advance(TimeSpan.FromMinutes(31));
        var expired = await Assert.ThrowsAsync<ConflictException>(() => _handler.QuoteAsync(_userId, order.Id, _ct));
        Assert.Equal("payment.not_payable", expired.Code);
    }

    [Fact]
    public async Task Capture_marks_paid_reduces_stock_clears_cart_and_is_idempotent()
    {
        _db.ShopCartItems.Add(new ShopCartItem { UserId = _userId, ProductId = _product.Id, Quantity = 2 });
        await _db.SaveChangesAsync(_ct);
        var order = Order(2);
        var payment = PaymentFor(order);

        Assert.True((await _handler.OnCapturedAsync(payment, _ct)).Fulfilled);
        Assert.True((await _handler.OnCapturedAsync(payment, _ct)).Fulfilled); // retried: no second decrement

        var (paid, stock) = await ReadAsync(order.Id);
        Assert.Equal(ShopOrderStatus.Paid, paid.Status);
        Assert.Equal(payment.Id, paid.PaymentId);
        Assert.Equal("JK/2026-27/000001", paid.InvoiceNumber);
        Assert.Equal(0, stock);
        Assert.False(await _db.ShopCartItems.AnyAsync(c => c.UserId == _userId, _ct));
        Assert.Single(_events.Calls, c => c == $"order-paid:{order.Id}");
    }

    [Fact]
    public async Task Capture_after_the_stock_ran_out_refunds_and_keeps_stock_untouched()
    {
        var first = Order(2);
        var second = Order(1);
        Assert.True((await _handler.OnCapturedAsync(PaymentFor(first), _ct)).Fulfilled);

        var outcome = await _handler.OnCapturedAsync(PaymentFor(second), _ct);

        Assert.False(outcome.Fulfilled);
        var (refunded, stock) = await ReadAsync(second.Id);
        Assert.Equal(ShopOrderStatus.Refunded, refunded.Status);
        Assert.Equal(0, stock);
    }

    [Fact]
    public async Task Capture_for_a_cancelled_order_refunds()
    {
        var order = Order(1, ShopOrderStatus.Cancelled);
        var outcome = await _handler.OnCapturedAsync(PaymentFor(order), _ct);
        Assert.False(outcome.Fulfilled);
        Assert.Equal(2, (await ReadAsync(order.Id)).Stock);
    }

    [Fact]
    public async Task Late_capture_after_expiry_is_honoured_while_stock_lasts()
    {
        var order = Order(1, ShopOrderStatus.Expired);
        _clock.Advance(TimeSpan.FromHours(2));

        Assert.True((await _handler.OnCapturedAsync(PaymentFor(order), _ct)).Fulfilled);

        var (paid, stock) = await ReadAsync(order.Id);
        Assert.Equal(ShopOrderStatus.Paid, paid.Status);
        Assert.Equal(1, stock);
    }

    [Fact]
    public async Task A_second_payment_for_an_already_paid_order_is_refunded()
    {
        var order = Order(1);
        Assert.True((await _handler.OnCapturedAsync(PaymentFor(order), _ct)).Fulfilled);
        Assert.False((await _handler.OnCapturedAsync(PaymentFor(order), _ct)).Fulfilled);
        Assert.Equal(1, (await ReadAsync(order.Id)).Stock);
    }
}
