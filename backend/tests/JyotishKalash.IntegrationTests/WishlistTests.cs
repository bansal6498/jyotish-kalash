using System.Net;
using System.Net.Http.Json;
using JyotishKalash.Application.Shop;
using JyotishKalash.Application.Users;
using JyotishKalash.Domain.Users;

namespace JyotishKalash.IntegrationTests;

/// <summary>The wishlist API: saving is idempotent, only live items can be saved, and each user sees only their own.</summary>
public sealed class WishlistTests(ApiFactory factory)
{
    private readonly CancellationToken _ct = TestContext.Current.CancellationToken;

    private async Task<HttpClient> UserAsync()
    {
        var client = factory.CreateClient();
        var login = await client.LoginUserAsync(TestClient.UniquePhone(), _ct);
        return client.WithToken(login.Tokens.AccessToken);
    }

    private async Task<Guid> ProductAsync()
    {
        var client = factory.CreateClient();
        var login = await client.LoginAdminAsync(ApiFactory.OwnerEmail, ApiFactory.OwnerPassword, _ct);
        var owner = client.WithToken(login.Tokens.AccessToken);
        var slug = "cat-" + Guid.NewGuid().ToString("N")[..10];
        var category = await owner.PostAsJsonAsync("/api/v1/admin/shop/categories", new SaveShopCategoryRequest("Gemstones", "रत्न", slug), TestClient.Json, _ct);
        var categoryDto = (await category.Content.ReadFromJsonAsync<AdminShopCategoryDto>(TestClient.Json, _ct))!;
        var sku = $"WL-{Guid.NewGuid():N}"[..20].ToUpperInvariant();
        var request = new SaveShopProductRequest(
            categoryDto.Id, "Blue Sapphire", "नीलम", null, null, null, null, sku,
            1030_00, 1230_00, 3, "7103", 5, true, null, false, true, ["https://cdn.example.com/bs.jpg"], 4);
        var response = await owner.PostAsJsonAsync("/api/v1/admin/shop/products", request, TestClient.Json, _ct);
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<AdminShopProductDto>(TestClient.Json, _ct))!.Id;
    }

    [Fact]
    public async Task Add_IsIdempotent_ListShowsTheItem_AndRemoveClearsIt()
    {
        using var user = await UserAsync();
        var productId = await ProductAsync();
        var url = new Uri($"/api/v1/me/wishlist/product/{productId}", UriKind.Relative);

        Assert.Equal(HttpStatusCode.NoContent, (await user.PutAsync(url, null, _ct)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await user.PutAsync(url, null, _ct)).StatusCode);

        var list = (await user.GetFromJsonAsync<List<WishlistItemDto>>("/api/v1/me/wishlist", TestClient.Json, _ct))!;
        var item = Assert.Single(list);
        Assert.Equal(WishlistKind.Product, item.Kind);
        Assert.Equal(productId, item.ItemId);
        Assert.Equal(1030_00, item.PricePaise);
        Assert.True(item.InStock);

        Assert.Equal(HttpStatusCode.NoContent, (await user.DeleteAsync(url, _ct)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await user.DeleteAsync(url, _ct)).StatusCode);
        Assert.Empty((await user.GetFromJsonAsync<List<WishlistItemDto>>("/api/v1/me/wishlist", TestClient.Json, _ct))!);
    }

    [Fact]
    public async Task Add_UnknownItem_IsNotFound_AndEachUserSeesOnlyTheirOwn()
    {
        using var alice = await UserAsync();
        using var bob = await UserAsync();
        var productId = await ProductAsync();

        using var missing = await alice.PutAsync(new Uri($"/api/v1/me/wishlist/pooja/{Guid.NewGuid()}", UriKind.Relative), null, _ct);
        Assert.Equal(HttpStatusCode.NotFound, missing.StatusCode);

        using var added = await alice.PutAsync(new Uri($"/api/v1/me/wishlist/product/{productId}", UriKind.Relative), null, _ct);
        Assert.Equal(HttpStatusCode.NoContent, added.StatusCode);
        Assert.Empty((await bob.GetFromJsonAsync<List<WishlistItemDto>>("/api/v1/me/wishlist", TestClient.Json, _ct))!);
    }

    [Fact]
    public async Task Wishlist_RequiresSignIn()
    {
        using var anonymous = factory.CreateClient();
        using var response = await anonymous.GetAsync("/api/v1/me/wishlist", _ct);
        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }
}
