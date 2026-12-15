using JyotishKalash.Api.Auth;
using JyotishKalash.Api.Http;
using JyotishKalash.Application.Common;
using JyotishKalash.Application.Shop;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace JyotishKalash.Api.Controllers;

/// <summary>Shop catalogue. Public.</summary>
[ApiController]
[Route($"{ApiRoutes.V1}/shop")]
[AllowAnonymous]
[Produces("application/json")]
public sealed class ShopController(ShopService shop) : ControllerBase
{
    /// <summary>Active categories in display order.</summary>
    [HttpGet("categories")]
    [ProducesResponseType<IReadOnlyList<ShopCategoryDto>>(StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<ShopCategoryDto>>> Categories(CancellationToken cancellationToken) =>
        Ok(await shop.ListCategoriesAsync(cancellationToken));

    /// <summary>Products, filtered by category (slug or id), text and featured; paged.</summary>
    [HttpGet("products")]
    [ProducesResponseType<PagedResult<ShopProductListItemDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    public async Task<ActionResult<PagedResult<ShopProductListItemDto>>> Products([FromQuery] ShopProductsQuery query, CancellationToken cancellationToken) =>
        Ok(await shop.ListProductsAsync(query, cancellationToken));

    /// <summary>One product with images, benefits and certificate details.</summary>
    /// <response code="404">Not found or not on sale.</response>
    [HttpGet("products/{id:guid}")]
    [ProducesResponseType<ShopProductDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    public async Task<ActionResult<ShopProductDto>> Product(Guid id, CancellationToken cancellationToken) =>
        Ok(await shop.GetProductAsync(id, cancellationToken));
}

/// <summary>My cart (kept on the server). Prices and totals are always worked out on the server.</summary>
[ApiController]
[Route($"{ApiRoutes.V1}/me/cart")]
[Authorize(Policy = AuthPolicies.UserOnly)]
[Produces("application/json")]
public sealed class MyCartController(ShopService shop) : ControllerBase
{
    /// <summary>The cart with current prices, stock and totals.</summary>
    [HttpGet]
    [ProducesResponseType<CartDto>(StatusCodes.Status200OK)]
    public async Task<ActionResult<CartDto>> Get(CancellationToken cancellationToken) =>
        Ok(await shop.GetCartAsync(User.GetSubjectId(), cancellationToken));

    /// <summary>Add a product (the quantity is added to what is already in the cart).</summary>
    /// <response code="404">Product not found or not on sale.</response>
    /// <response code="409">`shop.insufficient_stock`, `shop.quantity_limit` or `shop.cart_full`.</response>
    [HttpPost("items")]
    [ProducesResponseType<CartDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict, "application/problem+json")]
    public async Task<ActionResult<CartDto>> Add(AddCartItemRequest request, CancellationToken cancellationToken) =>
        Ok(await shop.AddToCartAsync(User.GetSubjectId(), request, cancellationToken));

    /// <summary>Set the quantity of a product in the cart.</summary>
    /// <response code="404">Not in the cart, or no longer on sale.</response>
    /// <response code="409">`shop.insufficient_stock` or `shop.quantity_limit`.</response>
    [HttpPut("items/{productId:guid}")]
    [ProducesResponseType<CartDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict, "application/problem+json")]
    public async Task<ActionResult<CartDto>> Update(Guid productId, UpdateCartItemRequest request, CancellationToken cancellationToken) =>
        Ok(await shop.UpdateCartItemAsync(User.GetSubjectId(), productId, request, cancellationToken));

    /// <summary>Remove a product from the cart (no error if it is not there).</summary>
    [HttpDelete("items/{productId:guid}")]
    [ProducesResponseType<CartDto>(StatusCodes.Status200OK)]
    public async Task<ActionResult<CartDto>> Remove(Guid productId, CancellationToken cancellationToken) =>
        Ok(await shop.RemoveCartItemAsync(User.GetSubjectId(), productId, cancellationToken));
}

/// <summary>Placing a shop order. Pay for it with <c>POST /payments</c> (purposeType <c>ShopOrder</c>, purposeId = order id).</summary>
[ApiController]
[Route($"{ApiRoutes.V1}/orders")]
[Authorize(Policy = AuthPolicies.UserOnly)]
[Produces("application/json")]
public sealed class OrdersController(ShopOrderService orders) : ControllerBase
{
    /// <summary>
    /// Place an order from the cart to one of my addresses. Prices, GST and shipping are worked out here; stock is checked
    /// but not held. The order waits for payment for 30 minutes.
    /// </summary>
    /// <response code="201">Placed; pay for it next.</response>
    /// <response code="404">Address not found (or not mine).</response>
    /// <response code="409">`shop.cart_empty`, `shop.product_unavailable`, `shop.insufficient_stock` or `shop.unavailable`.</response>
    [HttpPost]
    [EnableRateLimiting(RateLimitPolicies.Payments)]
    [ProducesResponseType<ShopOrderDto>(StatusCodes.Status201Created)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict, "application/problem+json")]
    public async Task<ActionResult<ShopOrderDto>> Create(CreateShopOrderRequest request, CancellationToken cancellationToken)
    {
        var order = await orders.CreateAsync(User.GetSubjectId(), request, cancellationToken);
        return CreatedAtAction(nameof(MyOrdersController.Get), "MyOrders", new { id = order.Id }, order);
    }
}

/// <summary>My shop orders.</summary>
[ApiController]
[Route($"{ApiRoutes.V1}/me/orders")]
[Authorize(Policy = AuthPolicies.UserOnly)]
[Produces("application/json")]
public sealed class MyOrdersController(ShopOrderService orders) : ControllerBase
{
    /// <summary>My orders, newest first (unpaid orders that lapsed are left out).</summary>
    [HttpGet]
    [ProducesResponseType<PagedResult<ShopOrderListItemDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    public async Task<ActionResult<PagedResult<ShopOrderListItemDto>>> List([FromQuery] PageRequest page, CancellationToken cancellationToken) =>
        Ok(await orders.ListMineAsync(User.GetSubjectId(), page, cancellationToken));

    /// <summary>One order with its status timeline and tracking.</summary>
    /// <response code="404">Not found (or not mine).</response>
    [HttpGet("{id:guid}")]
    [ProducesResponseType<ShopOrderDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    public async Task<ActionResult<ShopOrderDto>> Get(Guid id, CancellationToken cancellationToken) =>
        Ok(await orders.GetAsync(User.GetSubjectId(), id, cancellationToken));

    /// <summary>Cancel before the order is packed. A paid order is refunded in full automatically.</summary>
    /// <response code="404">Not found (or not mine).</response>
    /// <response code="409">`shop.not_cancellable`.</response>
    [HttpPost("{id:guid}/cancel")]
    [ProducesResponseType<ShopOrderDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict, "application/problem+json")]
    public async Task<ActionResult<ShopOrderDto>> Cancel(Guid id, CancelShopOrderRequest request, CancellationToken cancellationToken) =>
        Ok(await orders.CancelAsync(User.GetSubjectId(), id, request, cancellationToken));

    /// <summary>Tax invoice as a printable HTML page (GST included in prices, broken up per line and per rate).</summary>
    /// <response code="404">Not found (or not mine).</response>
    /// <response code="409">`shop.invoice_unavailable` until the order is paid.</response>
    [HttpGet("{id:guid}/invoice")]
    [Produces("text/html")]
    [ProducesResponseType<string>(StatusCodes.Status200OK, "text/html")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict, "application/problem+json")]
    public async Task<IActionResult> Invoice(Guid id, CancellationToken cancellationToken) =>
        Content(await orders.GetInvoiceHtmlAsync(User.GetSubjectId(), id, cancellationToken), "text/html; charset=utf-8");
}

/// <summary>Shop admin: categories, products, stock and orders. Every change is audited.</summary>
[ApiController]
[Route($"{ApiRoutes.V1}/admin/shop")]
[Authorize(Policy = AuthPolicies.AdminAny)]
[Produces("application/json")]
public sealed class AdminShopController(AdminShopService admin) : ControllerBase
{
    /// <summary>All categories with product counts.</summary>
    [HttpGet("categories")]
    [ProducesResponseType<IReadOnlyList<AdminShopCategoryDto>>(StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<AdminShopCategoryDto>>> Categories(CancellationToken cancellationToken) =>
        Ok(await admin.ListCategoriesAsync(User.GetAstrologerId(), cancellationToken));

    /// <summary>Add a category (English and Hindi names).</summary>
    /// <response code="409">`shop.slug_taken`.</response>
    [HttpPost("categories")]
    [ProducesResponseType<AdminShopCategoryDto>(StatusCodes.Status201Created)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict, "application/problem+json")]
    public async Task<ActionResult<AdminShopCategoryDto>> CreateCategory(SaveShopCategoryRequest request, CancellationToken cancellationToken)
    {
        var created = await admin.CreateCategoryAsync(User.GetSubjectId(), User.GetAstrologerId(), request, cancellationToken);
        return CreatedAtAction(nameof(Categories), null, created);
    }

    /// <summary>Change a category.</summary>
    /// <response code="404">Not found.</response>
    /// <response code="409">`shop.slug_taken`.</response>
    [HttpPut("categories/{id:guid}")]
    [ProducesResponseType<AdminShopCategoryDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict, "application/problem+json")]
    public async Task<ActionResult<AdminShopCategoryDto>> UpdateCategory(Guid id, SaveShopCategoryRequest request, CancellationToken cancellationToken) =>
        Ok(await admin.UpdateCategoryAsync(User.GetSubjectId(), User.GetAstrologerId(), id, request, cancellationToken));

    /// <summary>Set the display order of all categories.</summary>
    [HttpPut("categories/order")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    public async Task<IActionResult> ReorderCategories(ReorderRequest request, CancellationToken cancellationToken)
    {
        await admin.ReorderCategoriesAsync(User.GetSubjectId(), User.GetAstrologerId(), request, cancellationToken);
        return NoContent();
    }

    /// <summary>Products, with low-stock flags.</summary>
    [HttpGet("products")]
    [ProducesResponseType<PagedResult<AdminShopProductDto>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    public async Task<ActionResult<PagedResult<AdminShopProductDto>>> Products([FromQuery] AdminShopProductsQuery query, CancellationToken cancellationToken) =>
        Ok(await admin.ListProductsAsync(User.GetAstrologerId(), query, cancellationToken));

    /// <summary>One product.</summary>
    /// <response code="404">Not found.</response>
    [HttpGet("products/{id:guid}")]
    [ProducesResponseType<AdminShopProductDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    public async Task<ActionResult<AdminShopProductDto>> Product(Guid id, CancellationToken cancellationToken) =>
        Ok(await admin.GetProductAsync(User.GetAstrologerId(), id, cancellationToken));

    /// <summary>Add a product. Images are URLs from <c>POST /admin/uploads</c>, in display order.</summary>
    /// <response code="409">`shop.sku_taken`.</response>
    [HttpPost("products")]
    [ProducesResponseType<AdminShopProductDto>(StatusCodes.Status201Created)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict, "application/problem+json")]
    public async Task<ActionResult<AdminShopProductDto>> CreateProduct(SaveShopProductRequest request, CancellationToken cancellationToken)
    {
        var created = await admin.CreateProductAsync(User.GetSubjectId(), User.GetAstrologerId(), request, cancellationToken);
        return CreatedAtAction(nameof(Product), new { id = created.Id }, created);
    }

    /// <summary>Change a product (stock is not changed here; use the stock adjustment). Orders already placed keep their price.</summary>
    /// <response code="404">Not found.</response>
    /// <response code="409">`shop.sku_taken` or `shop.changed` (a sale happened meanwhile; reload).</response>
    [HttpPut("products/{id:guid}")]
    [ProducesResponseType<AdminShopProductDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict, "application/problem+json")]
    public async Task<ActionResult<AdminShopProductDto>> UpdateProduct(Guid id, SaveShopProductRequest request, CancellationToken cancellationToken) =>
        Ok(await admin.UpdateProductAsync(User.GetSubjectId(), User.GetAstrologerId(), id, request, cancellationToken));

    /// <summary>Set the display order of products (the ids given get positions 0, 1, 2…).</summary>
    [HttpPut("products/order")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    public async Task<IActionResult> ReorderProducts(ReorderRequest request, CancellationToken cancellationToken)
    {
        await admin.ReorderProductsAsync(User.GetSubjectId(), User.GetAstrologerId(), request, cancellationToken);
        return NoContent();
    }

    /// <summary>Add or remove stock with a reason (audited).</summary>
    /// <response code="404">Not found.</response>
    /// <response code="409">`shop.stock_negative`.</response>
    [HttpPost("products/{id:guid}/stock")]
    [ProducesResponseType<AdminShopProductDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict, "application/problem+json")]
    public async Task<ActionResult<AdminShopProductDto>> AdjustStock(Guid id, AdjustStockRequest request, CancellationToken cancellationToken) =>
        Ok(await admin.AdjustStockAsync(User.GetSubjectId(), User.GetAstrologerId(), id, request, cancellationToken));

    /// <summary>Orders, by status (default: every paid order, newest first).</summary>
    [HttpGet("orders")]
    [ProducesResponseType<PagedResult<AdminShopOrderListItem>>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    public async Task<ActionResult<PagedResult<AdminShopOrderListItem>>> Orders([FromQuery] AdminShopOrdersQuery query, CancellationToken cancellationToken) =>
        Ok(await admin.ListOrdersAsync(User.GetAstrologerId(), query, cancellationToken));

    /// <summary>One order with the buyer, address (for the packing slip) and the next allowed statuses.</summary>
    /// <response code="404">Not found.</response>
    [HttpGet("orders/{id:guid}")]
    [ProducesResponseType<AdminShopOrderDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    public async Task<ActionResult<AdminShopOrderDto>> Order(Guid id, CancellationToken cancellationToken) =>
        Ok(await admin.GetOrderAsync(User.GetAstrologerId(), id, cancellationToken));

    /// <summary>Mark packed, shipped (courier + tracking number) or delivered. The buyer is notified when shipped and delivered.</summary>
    /// <response code="404">Not found.</response>
    /// <response code="409">`shop.invalid_status_change` or `shop.changed`.</response>
    [HttpPost("orders/{id:guid}/status")]
    [ProducesResponseType<AdminShopOrderDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict, "application/problem+json")]
    public async Task<ActionResult<AdminShopOrderDto>> UpdateStatus(Guid id, UpdateShopOrderStatusRequest request, CancellationToken cancellationToken) =>
        Ok(await admin.UpdateOrderStatusAsync(User.GetSubjectId(), User.GetAstrologerId(), id, request, cancellationToken));

    /// <summary>Cancel an order not yet shipped. A paid order gets its stock back and is refunded in full.</summary>
    /// <response code="404">Not found.</response>
    /// <response code="409">`shop.not_cancellable`.</response>
    [HttpPost("orders/{id:guid}/cancel")]
    [ProducesResponseType<AdminShopOrderDto>(StatusCodes.Status200OK)]
    [ProducesResponseType<ValidationProblemDetails>(StatusCodes.Status400BadRequest, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status404NotFound, "application/problem+json")]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict, "application/problem+json")]
    public async Task<ActionResult<AdminShopOrderDto>> Cancel(Guid id, AdminCancelShopOrderRequest request, CancellationToken cancellationToken) =>
        Ok(await admin.CancelOrderAsync(User.GetSubjectId(), User.GetAstrologerId(), id, request, cancellationToken));
}
