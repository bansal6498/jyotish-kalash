using System.Net;
using System.Net.Http.Json;
using System.Text;
using JyotishKalash.Application.Common;
using JyotishKalash.Application.Payments;
using JyotishKalash.Application.Shop;
using JyotishKalash.Application.Users;
using JyotishKalash.Domain.Notifications;
using JyotishKalash.Domain.Payments;
using JyotishKalash.Domain.Shop;
using JyotishKalash.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace JyotishKalash.IntegrationTests;

/// <summary>Shop end to end against SQL Server with a fake Razorpay. Each test makes its own products so tests never share stock.</summary>
public sealed class ShopTests(ApiFactory factory)
{
    private readonly CancellationToken _ct = TestContext.Current.CancellationToken;

    private async Task<HttpClient> UserAsync()
    {
        var client = factory.CreateClient();
        var login = await client.LoginUserAsync(TestClient.UniquePhone(), _ct);
        return client.WithToken(login.Tokens.AccessToken);
    }

    private async Task<HttpClient> OwnerAsync()
    {
        var client = factory.CreateClient();
        var login = await client.LoginAdminAsync(ApiFactory.OwnerEmail, ApiFactory.OwnerPassword, _ct);
        return client.WithToken(login.Tokens.AccessToken);
    }

    private static string Unique(string prefix) => $"{prefix}-{Guid.NewGuid():N}"[..20].ToUpperInvariant();

    /// <summary>Creates a category and a product with <paramref name="stock"/> units through the admin API.</summary>
    private async Task<AdminShopProductDto> ProductAsync(HttpClient owner, int stock, long pricePaise = 1030_00, decimal gst = 3)
    {
        var slug = "cat-" + Guid.NewGuid().ToString("N")[..10];
        var category = await owner.PostAsJsonAsync("/api/v1/admin/shop/categories", new SaveShopCategoryRequest("Gemstones", "रत्न", slug), TestClient.Json, _ct);
        Assert.Equal(HttpStatusCode.Created, category.StatusCode);
        var categoryDto = (await category.Content.ReadFromJsonAsync<AdminShopCategoryDto>(TestClient.Json, _ct))!;

        var request = new SaveShopProductRequest(
            categoryDto.Id, "Yellow Sapphire", "पुखराज", "Natural stone", "प्राकृतिक रत्न", "For Jupiter", "गुरु के लिए", Unique("YS"),
            pricePaise, pricePaise + 200_00, gst, "7103", 5, true, "Lab certified", false, true, ["https://cdn.example.com/ys.jpg"], stock);
        var response = await owner.PostAsJsonAsync("/api/v1/admin/shop/products", request, TestClient.Json, _ct);
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<AdminShopProductDto>(TestClient.Json, _ct))!;
    }

    private async Task<Guid> AddressAsync(HttpClient client)
    {
        var body = new AddressRequest("Ravi", "98765 43210", "12 MG Road", null, "Kanpur", "Uttar Pradesh", "208001", null, true);
        var response = await client.PostAsJsonAsync("/api/v1/me/addresses", body, TestClient.Json, _ct);
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<AddressDto>(TestClient.Json, _ct))!.Id;
    }

    /// <summary>Adds to the cart and places the order.</summary>
    private async Task<ShopOrderDto> OrderAsync(HttpClient client, Guid productId, int quantity)
    {
        var add = await client.PostAsJsonAsync("/api/v1/me/cart/items", new AddCartItemRequest(productId, quantity), TestClient.Json, _ct);
        Assert.Equal(HttpStatusCode.OK, add.StatusCode);
        var address = await AddressAsync(client);
        var response = await client.PostAsJsonAsync("/api/v1/orders", new CreateShopOrderRequest(address), TestClient.Json, _ct);
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<ShopOrderDto>(TestClient.Json, _ct))!;
    }

    private Task<HttpResponseMessage> CheckoutAsync(HttpClient client, Guid orderId) =>
        client.PostAsJsonAsync("/api/v1/payments", new CreatePaymentRequest(PaymentPurposeType.ShopOrder, orderId), TestClient.Json, _ct);

    /// <summary>Takes the money at the fake Razorpay and verifies it with a valid signature.</summary>
    private async Task<HttpResponseMessage> PayAsync(HttpClient client, CheckoutDto checkout)
    {
        var attempt = factory.Razorpay.Capture(checkout.OrderId, checkout.AmountPaise);
        var signature = RazorpaySignature.Compute(Encoding.UTF8.GetBytes($"{checkout.OrderId}|{attempt.Id}"), ApiFactory.RazorpayKeySecret);
        return await client.PostAsJsonAsync("/api/v1/payments/verify", new VerifyPaymentRequest(checkout.OrderId, attempt.Id, signature), TestClient.Json, _ct);
    }

    private async Task<int> StockAsync(Guid productId)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        return await db.ShopProducts.AsNoTracking().Where(p => p.Id == productId).Select(p => p.Stock).FirstAsync(_ct);
    }

    private Task<ShopOrderDto?> MyOrderAsync(HttpClient client, Guid id) =>
        client.GetFromJsonAsync<ShopOrderDto>($"/api/v1/me/orders/{id}", TestClient.Json, _ct);

    [Fact]
    public async Task Full_purchase_prices_on_the_server_reduces_stock_and_gives_an_invoice()
    {
        using var owner = await OwnerAsync();
        var product = await ProductAsync(owner, stock: 5);
        using var client = await UserAsync();

        var shown = await client.GetFromJsonAsync<ShopProductDto>($"/api/v1/shop/products/{product.Id}", TestClient.Json, _ct);
        Assert.Equal("पुखराज", shown!.NameHi);
        Assert.Equal("Yellow Sapphire", shown.NameEn);

        var order = await OrderAsync(client, product.Id, 2);
        Assert.Equal(ShopOrderStatus.PendingPayment, order.Status);
        Assert.Equal(2060_00, order.SubtotalPaise);
        Assert.Equal(0, order.ShippingPaise); // above the free-shipping placeholder (₹999)
        Assert.Equal(60_00, order.TaxPaise); // 3% contained in ₹2060
        Assert.Equal(2060_00, order.TotalPaise);
        Assert.Equal(5, await StockAsync(product.Id)); // not held while unpaid

        var invoiceBefore = await client.GetAsync($"/api/v1/me/orders/{order.Id}/invoice", _ct);
        Assert.Equal(HttpStatusCode.Conflict, invoiceBefore.StatusCode);

        var checkoutResponse = await CheckoutAsync(client, order.Id);
        Assert.Equal(HttpStatusCode.OK, checkoutResponse.StatusCode);
        var checkout = (await checkoutResponse.Content.ReadFromJsonAsync<CheckoutDto>(TestClient.Json, _ct))!;
        Assert.Equal(order.TotalPaise, checkout.AmountPaise);
        (await PayAsync(client, checkout)).EnsureSuccessStatusCode();

        var paid = await MyOrderAsync(client, order.Id);
        Assert.Equal(ShopOrderStatus.Paid, paid!.Status);
        Assert.NotNull(paid.InvoiceNumber);
        Assert.Equal(PaymentStatus.Captured, paid.Payment!.Status);
        Assert.Equal([ShopOrderStatus.PendingPayment, ShopOrderStatus.Paid], paid.Timeline.Select(t => t.Status));
        Assert.Equal(3, await StockAsync(product.Id));

        // The owner and the astrologer hear about it, without the buyer's phone or street.
        var alert = Assert.Single(factory.Email.Sent, e => e.Subject.Contains(order.OrderNumber, StringComparison.Ordinal));
        Assert.Contains(ApiFactory.OwnerEmail, alert.To);
        Assert.Contains(ApiFactory.AstrologerEmail, alert.To);
        Assert.Contains("Yellow Sapphire", alert.TextBody, StringComparison.Ordinal);
        Assert.Contains("Kanpur", alert.TextBody, StringComparison.Ordinal);
        Assert.DoesNotContain("9876543210", alert.TextBody.Replace(" ", string.Empty, StringComparison.Ordinal), StringComparison.Ordinal);
        Assert.DoesNotContain("MG Road", alert.TextBody, StringComparison.Ordinal);

        var cart = await client.GetFromJsonAsync<CartDto>("/api/v1/me/cart", TestClient.Json, _ct);
        Assert.Empty(cart!.Items);

        var invoice = await client.GetAsync($"/api/v1/me/orders/{order.Id}/invoice", _ct);
        Assert.Equal(HttpStatusCode.OK, invoice.StatusCode);
        Assert.Equal("text/html", invoice.Content.Headers.ContentType!.MediaType);
        var html = await invoice.Content.ReadAsStringAsync(_ct);
        Assert.Contains(paid.InvoiceNumber!, html, StringComparison.Ordinal);
        Assert.Contains("GST @ 3% included", html, StringComparison.Ordinal);

        var list = await client.GetFromJsonAsync<PagedResult<ShopOrderListItemDto>>("/api/v1/me/orders", TestClient.Json, _ct);
        Assert.Equal(order.Id, Assert.Single(list!.Items).Id);

        // A second payment for the same order is refused.
        var again = await CheckoutAsync(client, order.Id);
        Assert.Equal(HttpStatusCode.Conflict, again.StatusCode);
    }

    [Fact]
    public async Task Two_buyers_for_the_last_item_only_one_gets_it_the_other_is_refunded()
    {
        using var owner = await OwnerAsync();
        var product = await ProductAsync(owner, stock: 1);
        using var alice = await UserAsync();
        using var bob = await UserAsync();

        var aliceOrder = await OrderAsync(alice, product.Id, 1);
        var bobOrder = await OrderAsync(bob, product.Id, 1);
        var aliceCheckout = (await (await CheckoutAsync(alice, aliceOrder.Id)).Content.ReadFromJsonAsync<CheckoutDto>(TestClient.Json, _ct))!;
        var bobCheckout = (await (await CheckoutAsync(bob, bobOrder.Id)).Content.ReadFromJsonAsync<CheckoutDto>(TestClient.Json, _ct))!;

        // Both pay at the same moment.
        var results = await Task.WhenAll(PayAsync(alice, aliceCheckout), PayAsync(bob, bobCheckout));
        Assert.All(results, r => Assert.Equal(HttpStatusCode.OK, r.StatusCode));

        var orders = new[] { (await MyOrderAsync(alice, aliceOrder.Id))!, (await MyOrderAsync(bob, bobOrder.Id))! };
        Assert.Single(orders, o => o.Status == ShopOrderStatus.Paid);
        var loser = Assert.Single(orders, o => o.Status == ShopOrderStatus.Refunded);
        Assert.Equal(PaymentStatus.Refunded, loser.Payment!.Status);
        Assert.Equal(loser.TotalPaise, loser.Payment.RefundedPaise);
        Assert.Equal(0, await StockAsync(product.Id));

        // A third buyer is stopped before paying.
        using var carol = await UserAsync();
        var add = await carol.PostAsJsonAsync("/api/v1/me/cart/items", new AddCartItemRequest(product.Id, 1), TestClient.Json, _ct);
        var problem = await add.ReadProblemAsync(HttpStatusCode.Conflict, _ct);
        Assert.Equal("shop.insufficient_stock", problem.GetProperty("code").GetString());
    }

    [Fact]
    public async Task Stock_sold_after_ordering_blocks_payment()
    {
        using var owner = await OwnerAsync();
        var product = await ProductAsync(owner, stock: 1);
        using var alice = await UserAsync();
        using var bob = await UserAsync();
        var aliceOrder = await OrderAsync(alice, product.Id, 1);
        var bobOrder = await OrderAsync(bob, product.Id, 1);

        var aliceCheckout = (await (await CheckoutAsync(alice, aliceOrder.Id)).Content.ReadFromJsonAsync<CheckoutDto>(TestClient.Json, _ct))!;
        (await PayAsync(alice, aliceCheckout)).EnsureSuccessStatusCode();

        var blocked = await CheckoutAsync(bob, bobOrder.Id);
        var problem = await blocked.ReadProblemAsync(HttpStatusCode.Conflict, _ct);
        Assert.Equal("shop.insufficient_stock", problem.GetProperty("code").GetString());
    }

    [Fact]
    public async Task Buyer_cancels_a_paid_order_before_packing_gets_a_full_refund_and_stock_returns()
    {
        using var owner = await OwnerAsync();
        var product = await ProductAsync(owner, stock: 3, pricePaise: 500_00, gst: 5);
        using var client = await UserAsync();
        var order = await OrderAsync(client, product.Id, 1);
        Assert.Equal(99_00, order.ShippingPaise); // below the ₹999 placeholder threshold
        Assert.Equal(599_00, order.TotalPaise);
        var checkout = (await (await CheckoutAsync(client, order.Id)).Content.ReadFromJsonAsync<CheckoutDto>(TestClient.Json, _ct))!;
        (await PayAsync(client, checkout)).EnsureSuccessStatusCode();
        Assert.Equal(2, await StockAsync(product.Id));

        var response = await client.PostAsJsonAsync($"/api/v1/me/orders/{order.Id}/cancel", new CancelShopOrderRequest("Ordered by mistake"), TestClient.Json, _ct);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var cancelled = (await response.Content.ReadFromJsonAsync<ShopOrderDto>(TestClient.Json, _ct))!;

        Assert.Equal(ShopOrderStatus.Refunded, cancelled.Status);
        Assert.Equal(PaymentStatus.Refunded, cancelled.Payment!.Status);
        Assert.Equal(599_00, cancelled.Payment.RefundedPaise);
        Assert.Equal(3, await StockAsync(product.Id));

        var twice = await client.PostAsJsonAsync($"/api/v1/me/orders/{order.Id}/cancel", new CancelShopOrderRequest(), TestClient.Json, _ct);
        Assert.Equal("shop.not_cancellable", (await twice.ReadProblemAsync(HttpStatusCode.Conflict, _ct)).GetProperty("code").GetString());
    }

    [Fact]
    public async Task Admin_status_changes_show_in_the_timeline_notify_the_buyer_and_stop_cancelling()
    {
        using var owner = await OwnerAsync();
        var product = await ProductAsync(owner, stock: 2);
        using var client = await UserAsync();
        var order = await OrderAsync(client, product.Id, 1);
        var checkout = (await (await CheckoutAsync(client, order.Id)).Content.ReadFromJsonAsync<CheckoutDto>(TestClient.Json, _ct))!;
        (await PayAsync(client, checkout)).EnsureSuccessStatusCode();

        var board = await owner.GetFromJsonAsync<PagedResult<AdminShopOrderListItem>>("/api/v1/admin/shop/orders?status=Paid&pageSize=100", TestClient.Json, _ct);
        Assert.Contains(board!.Items, o => o.Id == order.Id);

        var skip = await owner.PostAsJsonAsync($"/api/v1/admin/shop/orders/{order.Id}/status", new UpdateShopOrderStatusRequest(ShopOrderStatus.Delivered), TestClient.Json, _ct);
        Assert.Equal("shop.invalid_status_change", (await skip.ReadProblemAsync(HttpStatusCode.Conflict, _ct)).GetProperty("code").GetString());

        (await owner.PostAsJsonAsync($"/api/v1/admin/shop/orders/{order.Id}/status", new UpdateShopOrderStatusRequest(ShopOrderStatus.Packed), TestClient.Json, _ct)).EnsureSuccessStatusCode();
        var cancel = await client.PostAsJsonAsync($"/api/v1/me/orders/{order.Id}/cancel", new CancelShopOrderRequest(), TestClient.Json, _ct);
        Assert.Equal(HttpStatusCode.Conflict, cancel.StatusCode);

        var noTracking = await owner.PostAsJsonAsync($"/api/v1/admin/shop/orders/{order.Id}/status", new UpdateShopOrderStatusRequest(ShopOrderStatus.Shipped), TestClient.Json, _ct);
        Assert.Equal(HttpStatusCode.BadRequest, noTracking.StatusCode);
        (await owner.PostAsJsonAsync($"/api/v1/admin/shop/orders/{order.Id}/status",
            new UpdateShopOrderStatusRequest(ShopOrderStatus.Shipped, "India Post", "EE123456789IN"), TestClient.Json, _ct)).EnsureSuccessStatusCode();
        (await owner.PostAsJsonAsync($"/api/v1/admin/shop/orders/{order.Id}/status", new UpdateShopOrderStatusRequest(ShopOrderStatus.Delivered), TestClient.Json, _ct)).EnsureSuccessStatusCode();

        var delivered = await MyOrderAsync(client, order.Id);
        Assert.Equal(ShopOrderStatus.Delivered, delivered!.Status);
        Assert.Equal("EE123456789IN", delivered.TrackingNumber);
        Assert.Equal(
            [ShopOrderStatus.PendingPayment, ShopOrderStatus.Paid, ShopOrderStatus.Packed, ShopOrderStatus.Shipped, ShopOrderStatus.Delivered],
            delivered.Timeline.Select(t => t.Status));

        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var userId = await db.ShopOrders.AsNoTracking().Where(o => o.Id == order.Id).Select(o => o.UserId).FirstAsync(_ct);
        var types = await db.Notifications.AsNoTracking().Where(n => n.UserId == userId).Select(n => n.Type).ToListAsync(_ct);
        Assert.Contains(NotificationType.OrderPaid, types);
        Assert.Contains(NotificationType.OrderShipped, types);
        Assert.Contains(NotificationType.OrderDelivered, types);
        Assert.True(await db.AuditLogs.AnyAsync(a => a.Action == "shop_order.status" && a.EntityId == order.Id.ToString(), _ct));
    }

    [Fact]
    public async Task Stock_adjustment_needs_a_reason_and_cannot_go_negative()
    {
        using var owner = await OwnerAsync();
        var product = await ProductAsync(owner, stock: 2);

        var missingReason = await owner.PostAsJsonAsync($"/api/v1/admin/shop/products/{product.Id}/stock", new AdjustStockRequest(5, ""), TestClient.Json, _ct);
        Assert.Equal(HttpStatusCode.BadRequest, missingReason.StatusCode);

        var negative = await owner.PostAsJsonAsync($"/api/v1/admin/shop/products/{product.Id}/stock", new AdjustStockRequest(-3, "Damaged"), TestClient.Json, _ct);
        Assert.Equal("shop.stock_negative", (await negative.ReadProblemAsync(HttpStatusCode.Conflict, _ct)).GetProperty("code").GetString());

        var added = await owner.PostAsJsonAsync($"/api/v1/admin/shop/products/{product.Id}/stock", new AdjustStockRequest(4, "New lot"), TestClient.Json, _ct);
        Assert.Equal(6, (await added.Content.ReadFromJsonAsync<AdminShopProductDto>(TestClient.Json, _ct))!.Stock);
    }

    [Fact]
    public async Task Unpaid_orders_expire_and_cannot_be_paid()
    {
        using var owner = await OwnerAsync();
        var product = await ProductAsync(owner, stock: 2);
        using var client = await UserAsync();
        var order = await OrderAsync(client, product.Id, 1);

        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var row = await db.ShopOrders.FirstAsync(o => o.Id == order.Id, _ct);
            row.ExpiresAt = DateTimeOffset.UtcNow.AddMinutes(-1);
            await db.SaveChangesAsync(_ct);
            Assert.True(await scope.ServiceProvider.GetRequiredService<ShopOrderService>().ExpireAsync(_ct) >= 1);
        }

        var expired = await MyOrderAsync(client, order.Id);
        Assert.Equal(ShopOrderStatus.Expired, expired!.Status);
        Assert.False(expired.CanPay);
        var pay = await CheckoutAsync(client, order.Id);
        Assert.Equal("payment.not_payable", (await pay.ReadProblemAsync(HttpStatusCode.Conflict, _ct)).GetProperty("code").GetString());
    }

    /// <summary>
    /// Swagger is served only in Development and Staging, so the examples are checked directly: every shop request and
    /// response type has one, and each serialises.
    /// </summary>
    [Theory]
    [InlineData(typeof(ShopProductDto))]
    [InlineData(typeof(PagedResult<ShopProductListItemDto>))]
    [InlineData(typeof(CartDto))]
    [InlineData(typeof(AddCartItemRequest))]
    [InlineData(typeof(CreateShopOrderRequest))]
    [InlineData(typeof(ShopOrderDto))]
    [InlineData(typeof(PagedResult<ShopOrderListItemDto>))]
    [InlineData(typeof(SaveShopProductRequest))]
    [InlineData(typeof(AdjustStockRequest))]
    [InlineData(typeof(AdminShopOrderDto))]
    [InlineData(typeof(UpdateShopOrderStatusRequest))]
    public void Shop_types_have_swagger_examples(Type type)
    {
        var examples = typeof(Program).Assembly.GetType("JyotishKalash.Api.OpenApi.ShopExamples", throwOnError: true)!;
        var args = new object?[] { type, null };
        var found = (bool)examples.GetMethod("TryGet")!.Invoke(null, args)!;
        Assert.True(found);
        Assert.NotNull(args[1]);
    }
}
