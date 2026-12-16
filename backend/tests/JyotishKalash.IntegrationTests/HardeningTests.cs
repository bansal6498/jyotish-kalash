using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using JyotishKalash.Application.Admin;
using JyotishKalash.Application.Auth;
using JyotishKalash.Application.Common;
using JyotishKalash.Application.Consultations;
using JyotishKalash.Application.Notifications;
using JyotishKalash.Application.Payments;
using JyotishKalash.Application.Poojas;
using JyotishKalash.Application.Shop;
using JyotishKalash.Application.Users;
using JyotishKalash.Domain.Admins;
using JyotishKalash.Domain.Astrology;
using JyotishKalash.Domain.Auditing;
using JyotishKalash.Domain.Common;
using JyotishKalash.Domain.Consultations;
using JyotishKalash.Domain.Notifications;
using JyotishKalash.Domain.Payments;
using JyotishKalash.Domain.Poojas;
using JyotishKalash.Domain.Shop;
using JyotishKalash.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace JyotishKalash.IntegrationTests;

/// <summary>1.11 hardening: ownership across users, account deletion, revoked accounts, admin lockout, headers, webhook redaction.</summary>
public sealed class HardeningTests(ApiFactory factory)
{
    private const string AdminPassword = "Str0ng-Passw0rd!42";

    private static readonly PoojaParticipant Participant =
        new("Rahul Sharma", new DateOnly(1990, 4, 12), "06:45", "Kanpur", "Suresh Sharma", "Ramesh Sharma", "Bharadwaj");

    private readonly CancellationToken _ct = TestContext.Current.CancellationToken;

    private sealed record SignedIn(HttpClient Client, Guid UserId, string Phone, AuthTokens Tokens) : IDisposable
    {
        public void Dispose() => Client.Dispose();
    }

    private async Task<SignedIn> UserAsync()
    {
        var phone = TestClient.UniquePhone();
        var client = factory.CreateClient();
        var login = await client.LoginUserAsync(phone, _ct);
        client.WithToken(login.Tokens.AccessToken);
        var me = await client.GetFromJsonAsync<MeDto>("/api/v1/me", TestClient.Json, _ct);
        return new SignedIn(client, me!.Id, phone, login.Tokens);
    }

    private async Task<HttpClient> OwnerAsync()
    {
        var client = factory.CreateClient();
        var login = await client.LoginAdminAsync(ApiFactory.OwnerEmail, ApiFactory.OwnerPassword, _ct);
        return client.WithToken(login.Tokens.AccessToken);
    }

    private async Task<T> InDbAsync<T>(Func<AppDbContext, Task<T>> query)
    {
        using var scope = factory.Services.CreateScope();
        return await query(scope.ServiceProvider.GetRequiredService<AppDbContext>());
    }

    private async Task<BirthProfileDto> ProfileAsync(HttpClient client)
    {
        var request = new BirthProfileRequest("Self", "Ravi Kumar", Gender.Male, new DateOnly(1988, 3, 21), new TimeOnly(5, 45), false,
            "Kanpur, Kanpur Nagar, Uttar Pradesh", 26.46523, 80.34975, "Asia/Kolkata", true);
        var response = await client.PostAsJsonAsync("/api/v1/me/birth-profiles", request, TestClient.Json, _ct);
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<BirthProfileDto>(TestClient.Json, _ct))!;
    }

    private async Task<AddressDto> AddressAsync(HttpClient client)
    {
        var body = new AddressRequest("Ravi Kumar", "98765 43210", "12 MG Road", "Near the temple", "Kanpur", "Uttar Pradesh", "208001", "Opposite park", true);
        var response = await client.PostAsJsonAsync("/api/v1/me/addresses", body, TestClient.Json, _ct);
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<AddressDto>(TestClient.Json, _ct))!;
    }

    private async Task<ShopOrderDto> OrderAsync(HttpClient owner, HttpClient client, Guid addressId)
    {
        var slug = "cat-" + Guid.NewGuid().ToString("N")[..10];
        var category = await owner.PostAsJsonAsync("/api/v1/admin/shop/categories", new SaveShopCategoryRequest("Malas", "मालाएँ", slug), TestClient.Json, _ct);
        var categoryId = (await category.Content.ReadFromJsonAsync<AdminShopCategoryDto>(TestClient.Json, _ct))!.Id;
        var sku = $"RM-{Guid.NewGuid():N}"[..16].ToUpperInvariant();
        var productResponse = await owner.PostAsJsonAsync("/api/v1/admin/shop/products",
            new SaveShopProductRequest(categoryId, "Rudraksha Mala", "रुद्राक्ष माला", null, null, null, null, sku, 1500_00, 1600_00, 3, null, 0, true,
                null, false, true, ["https://cdn.example.com/rm.jpg"], 10), TestClient.Json, _ct);
        Assert.Equal(HttpStatusCode.Created, productResponse.StatusCode);
        var product = (await productResponse.Content.ReadFromJsonAsync<AdminShopProductDto>(TestClient.Json, _ct))!;

        (await client.PostAsJsonAsync("/api/v1/me/cart/items", new AddCartItemRequest(product.Id, 1), TestClient.Json, _ct)).EnsureSuccessStatusCode();
        var response = await client.PostAsJsonAsync("/api/v1/orders", new CreateShopOrderRequest(addressId, "Leave at the gate"), TestClient.Json, _ct);
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<ShopOrderDto>(TestClient.Json, _ct))!;
    }

    private async Task<PoojaBookingDto> PaidPoojaAsync(HttpClient owner, HttpClient client)
    {
        var poojaResponse = await owner.PostAsJsonAsync("/api/v1/admin/poojas", new SavePoojaRequest(
            "Navgraha Shanti", "नवग्रह शांति", null, null, null, null, null, null, null, 2100_00, false, 40, 20, 3, 0, true,
            [new SavePoojaPlaceRequest(null, "Ujjain", "उज्जैन")]), TestClient.Json, _ct);
        Assert.Equal(HttpStatusCode.Created, poojaResponse.StatusCode);
        var pooja = (await poojaResponse.Content.ReadFromJsonAsync<AdminPoojaDto>(TestClient.Json, _ct))!;

        var bookingResponse = await client.PostAsJsonAsync("/api/v1/pooja-bookings",
            new CreatePoojaBookingRequest(pooja.Id, pooja.Places[0].Id, [Participant], "Peace at home", null, false), TestClient.Json, _ct);
        Assert.Equal(HttpStatusCode.Created, bookingResponse.StatusCode);
        var booking = (await bookingResponse.Content.ReadFromJsonAsync<PoojaBookingDto>(TestClient.Json, _ct))!;

        var checkoutResponse = await client.PostAsJsonAsync("/api/v1/payments", new CreatePaymentRequest(PaymentPurposeType.Pooja, booking.Id), TestClient.Json, _ct);
        Assert.Equal(HttpStatusCode.OK, checkoutResponse.StatusCode);
        var checkout = (await checkoutResponse.Content.ReadFromJsonAsync<CheckoutDto>(TestClient.Json, _ct))!;
        var attempt = factory.Razorpay.Capture(checkout.OrderId, checkout.AmountPaise);
        var signature = RazorpaySignature.Compute(Encoding.UTF8.GetBytes($"{checkout.OrderId}|{attempt.Id}"), ApiFactory.RazorpayKeySecret);
        (await client.PostAsJsonAsync("/api/v1/payments/verify", new VerifyPaymentRequest(checkout.OrderId, attempt.Id, signature), TestClient.Json, _ct))
            .EnsureSuccessStatusCode();
        return booking;
    }

    /// <summary>A consultation booking written straight to the database, so the test takes no bookable slot.</summary>
    private Task<Guid> ConsultationAsync(Guid userId, BookingStatus status, DateTimeOffset startAt) => InDbAsync(async db =>
    {
        var type = await db.ConsultationTypes.AsNoTracking().FirstAsync(_ct);
        var booking = new ConsultationBooking
        {
            BookingNumber = "C-" + Guid.NewGuid().ToString("N")[..6].ToUpperInvariant(),
            UserId = userId,
            AstrologerId = type.AstrologerId,
            ConsultationTypeId = type.Id,
            StartAt = startAt,
            EndAt = startAt.AddMinutes(type.DurationMinutes),
            Mode = type.Mode,
            PricePaise = type.PricePaise,
            Status = status,
            Question = "Will my marriage happen this year?",
            MeetLink = "https://meet.google.com/abc-defg-hij",
        };
        db.ConsultationBookings.Add(booking);
        await db.SaveChangesAsync(_ct);
        return booking.Id;
    });

    private static DateTimeOffset RandomPast() =>
        new DateTimeOffset(2021, 1, 1, 0, 0, 0, TimeSpan.Zero).AddMinutes(Random.Shared.Next(0, 500_000));

    [Fact]
    public async Task Another_user_gets_404_for_every_resource_of_mine()
    {
        using var owner = await OwnerAsync();
        using var a = await UserAsync();
        using var b = await UserAsync();

        var profile = await ProfileAsync(a.Client);
        var address = await AddressAsync(a.Client);
        var order = await OrderAsync(owner, a.Client, address.Id);
        var pooja = await PaidPoojaAsync(owner, a.Client);
        var payments = await a.Client.GetFromJsonAsync<PagedResult<MyPaymentDto>>("/api/v1/me/payments", TestClient.Json, _ct);
        var paymentId = Assert.Single(payments!.Items).Id;
        var consultationId = await ConsultationAsync(a.UserId, BookingStatus.Completed, RandomPast());
        (Guid matchId, Guid notificationId) = await InDbAsync<(Guid, Guid)>(async db =>
        {
            var match = new MatchReport
            {
                UserId = a.UserId, BoyName = "Ravi", GirlName = "Asha", BoyInputJson = "{}", GirlInputJson = "{}",
                Provider = "Fake", SettingsJson = "{}", ResultJson = "{}", RawJson = "{}",
            };
            var notification = new Notification
            {
                UserId = a.UserId, Type = NotificationType.Announcement, Category = NotificationCategory.Updates,
                TitleEn = "Hi", TitleHi = "नमस्ते", BodyEn = "Body", BodyHi = "विवरण", SentAt = DateTimeOffset.UtcNow,
            };
            db.MatchReports.Add(match);
            db.Notifications.Add(notification);
            await db.SaveChangesAsync(_ct);
            return (match.Id, notification.Id);
        });
        var deviceToken = "fcm-" + Guid.NewGuid().ToString("N");
        (await a.Client.PostAsJsonAsync("/api/v1/me/devices", new RegisterDeviceRequest(deviceToken, DevicePlatform.Android, "1.0.0", PreferredLanguage.En), TestClient.Json, _ct))
            .EnsureSuccessStatusCode();

        var reads = new[]
        {
            $"/api/v1/me/birth-profiles/{profile.Id}",
            $"/api/v1/me/birth-profiles/{profile.Id}/kundli",
            $"/api/v1/me/addresses/{address.Id}",
            $"/api/v1/me/orders/{order.Id}",
            $"/api/v1/me/orders/{order.Id}/invoice",
            $"/api/v1/me/pooja-bookings/{pooja.Id}",
            $"/api/v1/me/pooja-bookings/{pooja.Id}/certificate",
            $"/api/v1/me/payments/{paymentId}",
            $"/api/v1/me/consultations/{consultationId}",
            $"/api/v1/me/matching/{matchId}",
        };
        foreach (var url in reads)
        {
            using var response = await b.Client.GetAsync(url, _ct);
            Assert.True(response.StatusCode == HttpStatusCode.NotFound, $"GET {url} returned {(int)response.StatusCode}");
        }

        var writes = new (HttpMethod Method, string Url, object? Body)[]
        {
            (HttpMethod.Put, $"/api/v1/me/addresses/{address.Id}", new AddressRequest("X", "98765 43210", "1 Road", null, "Delhi", "Delhi", "110001", null, false)),
            (HttpMethod.Delete, $"/api/v1/me/addresses/{address.Id}", null),
            (HttpMethod.Delete, $"/api/v1/me/birth-profiles/{profile.Id}", null),
            (HttpMethod.Post, $"/api/v1/me/orders/{order.Id}/cancel", new CancelShopOrderRequest(null)),
            (HttpMethod.Post, $"/api/v1/me/pooja-bookings/{pooja.Id}/cancel", new CancelPoojaBookingRequest(null)),
            (HttpMethod.Post, $"/api/v1/me/pooja-bookings/{pooja.Id}/rebook", new RebookPoojaRequest()),
            (HttpMethod.Post, $"/api/v1/me/pooja-bookings/{pooja.Id}/pay-balance", null),
            (HttpMethod.Post, $"/api/v1/payments/{paymentId}/check", null),
            (HttpMethod.Post, "/api/v1/payments", new CreatePaymentRequest(PaymentPurposeType.ShopOrder, order.Id)),
            (HttpMethod.Post, $"/api/v1/me/consultations/{consultationId}/cancel", new CancelBookingRequest(null)),
            (HttpMethod.Delete, $"/api/v1/me/matching/{matchId}", null),
            (HttpMethod.Post, $"/api/v1/me/notifications/{notificationId}/read", null),
        };
        foreach (var (method, url, body) in writes)
        {
            using var request = new HttpRequestMessage(method, url) { Content = body is null ? null : JsonContent.Create(body, body.GetType(), options: TestClient.Json) };
            using var response = await b.Client.SendAsync(request, _ct);
            Assert.True(response.StatusCode == HttpStatusCode.NotFound, $"{method} {url} returned {(int)response.StatusCode}");
        }

        // Removing someone else's device token is a silent no-op: theirs stays.
        await b.Client.DeleteAsync($"/api/v1/me/devices/{deviceToken}", _ct);
        Assert.True(await InDbAsync(db => db.DeviceTokens.AnyAsync(d => d.Token == deviceToken && d.UserId == a.UserId, _ct)));

        // And A still has everything.
        Assert.Equal(HttpStatusCode.OK, (await a.Client.GetAsync($"/api/v1/me/addresses/{address.Id}", _ct)).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await a.Client.GetAsync($"/api/v1/me/birth-profiles/{profile.Id}", _ct)).StatusCode);
    }

    [Fact]
    public async Task Deleting_my_account_removes_personal_data_keeps_records_and_signs_out()
    {
        using var owner = await OwnerAsync();
        using var user = await UserAsync();
        (await user.Client.PutAsJsonAsync("/api/v1/me", new UpdateMeRequest("Ravi Kumar", "ravi@example.com", Gender.Male, PreferredLanguage.Hi), TestClient.Json, _ct))
            .EnsureSuccessStatusCode();
        var profile = await ProfileAsync(user.Client);
        (await user.Client.GetAsync($"/api/v1/me/birth-profiles/{profile.Id}/kundli", _ct)).EnsureSuccessStatusCode();
        var address = await AddressAsync(user.Client);
        var order = await OrderAsync(owner, user.Client, address.Id); // unpaid: lapses on deletion
        var pastConsultation = await ConsultationAsync(user.UserId, BookingStatus.Completed, RandomPast());
        (await user.Client.PostAsJsonAsync("/api/v1/me/devices", new RegisterDeviceRequest("fcm-" + Guid.NewGuid().ToString("N"), DevicePlatform.Android, "1.0.0", PreferredLanguage.Hi), TestClient.Json, _ct))
            .EnsureSuccessStatusCode();

        using var delete = await user.Client.DeleteAsync("/api/v1/me", _ct);
        Assert.Equal(HttpStatusCode.NoContent, delete.StatusCode);

        // The still-valid access token stops working at once, and so does the refresh token.
        using var me = await user.Client.GetAsync("/api/v1/me", _ct);
        Assert.Equal("auth.user_not_found", (await me.ReadProblemAsync(HttpStatusCode.Unauthorized, _ct)).GetProperty("code").GetString());
        using var cart = await user.Client.GetAsync("/api/v1/me/cart", _ct);
        Assert.Equal(HttpStatusCode.Unauthorized, cart.StatusCode);
        using var anonymous = factory.CreateClient();
        using var refresh = await anonymous.PostAsJsonAsync("/api/v1/auth/refresh", new RefreshRequest(user.Tokens.RefreshToken), TestClient.Json, _ct);
        Assert.Equal(HttpStatusCode.Unauthorized, refresh.StatusCode);
        Assert.Contains("firebase-" + user.Phone.TrimStart('+'), factory.FirebaseUsers.Deleted);

        await InDbAsync<bool>(async db =>
        {
            var row = await db.Users.IgnoreQueryFilters().AsNoTracking().SingleAsync(u => u.Id == user.UserId, _ct);
            Assert.True(row.IsDeleted);
            Assert.Equal(AccountDeletionService.DeletedMarker, row.PhoneNumber);
            Assert.Equal(AccountDeletionService.DeletedMarker, row.FirebaseUid);
            Assert.Null(row.Name);
            Assert.Null(row.Email);

            Assert.False(await db.BirthProfiles.AnyAsync(p => p.UserId == user.UserId, _ct));
            Assert.False(await db.Charts.AnyAsync(c => c.BirthProfileId == profile.Id, _ct));
            Assert.False(await db.Addresses.AnyAsync(a => a.UserId == user.UserId, _ct));
            Assert.False(await db.DeviceTokens.AnyAsync(d => d.UserId == user.UserId, _ct));
            Assert.False(await db.ShopCartItems.AnyAsync(i => i.UserId == user.UserId, _ct));
            Assert.False(await db.RefreshTokens.AnyAsync(t => t.OwnerId == user.UserId && t.RevokedAt == null, _ct));

            var keptOrder = await db.ShopOrders.AsNoTracking().SingleAsync(o => o.Id == order.Id, _ct);
            Assert.Equal(ShopOrderStatus.Expired, keptOrder.Status);
            Assert.Null(keptOrder.Notes);
            var snapshot = JsonSerializer.Deserialize<AddressSnapshot>(keptOrder.AddressSnapshotJson, TestClient.Json)!;
            Assert.Equal("Uttar Pradesh", snapshot.State);
            Assert.Equal(string.Empty, snapshot.Name);
            Assert.Equal(string.Empty, snapshot.Phone);
            Assert.Equal(string.Empty, snapshot.Line1);
            Assert.DoesNotContain("98765", keptOrder.AddressSnapshotJson, StringComparison.Ordinal);

            var keptBooking = await db.ConsultationBookings.AsNoTracking().SingleAsync(b => b.Id == pastConsultation, _ct);
            Assert.Null(keptBooking.Question);
            Assert.Null(keptBooking.MeetLink);
            Assert.Equal(BookingStatus.Completed, keptBooking.Status);

            var audit = await db.AuditLogs.AsNoTracking().SingleAsync(l => l.Action == "account.delete" && l.EntityId == user.UserId.ToString(), _ct);
            Assert.DoesNotContain(user.Phone, audit.DataJson ?? string.Empty, StringComparison.Ordinal);
            return true;
        });

        // Signing in again with the same phone starts a new, empty account.
        using var again = factory.CreateClient();
        var login = await again.LoginUserAsync(user.Phone, _ct);
        Assert.True(login.IsNewUser);
    }

    [Fact]
    public async Task Account_deletion_is_refused_while_a_paid_item_is_in_progress()
    {
        using var owner = await OwnerAsync();
        using var user = await UserAsync();
        var pooja = await PaidPoojaAsync(owner, user.Client);
        var upcoming = await ConsultationAsync(user.UserId, BookingStatus.Confirmed,
            new DateTimeOffset(2031, 1, 1, 0, 0, 0, TimeSpan.Zero).AddMinutes(Random.Shared.Next(0, 500_000)));

        using var delete = await user.Client.DeleteAsync("/api/v1/me", _ct);
        var problem = await delete.ReadProblemAsync(HttpStatusCode.Conflict, _ct);
        Assert.Equal("account.open_items", problem.GetProperty("code").GetString());
        var items = problem.GetProperty("items").EnumerateArray()
            .Select(i => (i.GetProperty("type").GetString(), i.GetProperty("id").GetGuid())).ToList();
        Assert.Contains(("pooja", pooja.Id), items);
        Assert.Contains(("consultation", upcoming), items);

        // Nothing was touched.
        using var me = await user.Client.GetAsync("/api/v1/me", _ct);
        Assert.Equal(HttpStatusCode.OK, me.StatusCode);
    }

    [Fact]
    public async Task The_owner_can_delete_an_account_on_request_and_the_astrologer_cannot()
    {
        using var owner = await OwnerAsync();
        using var user = await UserAsync();
        var pooja = await PaidPoojaAsync(owner, user.Client);
        // Support blocks the account while the request is checked; deletion still works for a blocked user.
        (await owner.PostAsync($"/api/v1/admin/users/{user.UserId}/block", null, _ct)).EnsureSuccessStatusCode();

        using var astrologer = factory.CreateClient();
        var login = await astrologer.LoginAdminAsync(ApiFactory.AstrologerEmail, ApiFactory.AstrologerPassword, _ct);
        astrologer.WithToken(login.Tokens.AccessToken);
        using var forbidden = await astrologer.DeleteAsync($"/api/v1/admin/users/{user.UserId}", _ct);
        Assert.Equal(HttpStatusCode.Forbidden, forbidden.StatusCode);

        using var refused = await owner.DeleteAsync($"/api/v1/admin/users/{user.UserId}", _ct);
        var problem = await refused.ReadProblemAsync(HttpStatusCode.Conflict, _ct);
        Assert.Equal(pooja.Id, problem.GetProperty("items")[0].GetProperty("id").GetGuid());

        await InDbAsync(async db =>
        {
            var booking = await db.PoojaBookings.SingleAsync(b => b.Id == pooja.Id, _ct);
            booking.Status = PoojaBookingStatus.Completed;
            return await db.SaveChangesAsync(_ct);
        });
        using var deleted = await owner.DeleteAsync($"/api/v1/admin/users/{user.UserId}", _ct);
        Assert.Equal(HttpStatusCode.NoContent, deleted.StatusCode);

        await InDbAsync(async db =>
        {
            var row = await db.Users.IgnoreQueryFilters().SingleAsync(u => u.Id == user.UserId, _ct);
            Assert.True(row.IsDeleted);
            Assert.Equal(AccountDeletionService.DeletedMarker, row.PhoneNumber);
            var audit = await db.AuditLogs.Where(a => a.Action == "account.delete" && a.EntityId == user.UserId.ToString())
                .SingleAsync(_ct);
            Assert.Equal(ActorType.Admin, audit.ActorType);
            return 0;
        });
        using var again = await owner.DeleteAsync($"/api/v1/admin/users/{user.UserId}", _ct);
        Assert.Equal(HttpStatusCode.NotFound, again.StatusCode);
    }

    [Fact]
    public async Task A_blocked_user_is_refused_everywhere_at_once()
    {
        using var owner = await OwnerAsync();
        using var user = await UserAsync();
        Assert.Equal(HttpStatusCode.OK, (await user.Client.GetAsync("/api/v1/me/cart", _ct)).StatusCode);

        (await owner.PostAsync($"/api/v1/admin/users/{user.UserId}/block", null, _ct)).EnsureSuccessStatusCode();

        // The cart service never checked the account itself; the middleware now does.
        using var cart = await user.Client.GetAsync("/api/v1/me/cart", _ct);
        Assert.Equal("user.blocked", (await cart.ReadProblemAsync(HttpStatusCode.Forbidden, _ct)).GetProperty("code").GetString());

        // Public endpoints still work with the token attached.
        Assert.Equal(HttpStatusCode.OK, (await user.Client.GetAsync("/api/v1/app-config", _ct)).StatusCode);
    }

    private async Task<(Guid Id, string Email)> NewAdminAsync(HttpClient owner)
    {
        var email = $"admin-{Guid.NewGuid().ToString("N")[..12]}@example.com";
        var response = await owner.PostAsJsonAsync("/api/v1/admin/accounts", new CreateAdminAccountRequest("Helper", email, AdminRole.Owner, AdminPassword), TestClient.Json, _ct);
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return ((await response.Content.ReadFromJsonAsync<AdminAccountDto>(TestClient.Json, _ct))!.Id, email);
    }

    [Fact]
    public async Task A_deactivated_admin_loses_access_before_the_token_expires()
    {
        using var owner = await OwnerAsync();
        var (id, email) = await NewAdminAsync(owner);
        using var admin = factory.CreateClient();
        var login = await admin.LoginAdminAsync(email, AdminPassword, _ct);
        admin.WithToken(login.Tokens.AccessToken);
        Assert.Equal(HttpStatusCode.OK, (await admin.GetAsync("/api/v1/admin/payments", _ct)).StatusCode);

        (await owner.PostAsync($"/api/v1/admin/accounts/{id}/deactivate", null, _ct)).EnsureSuccessStatusCode();

        using var payments = await admin.GetAsync("/api/v1/admin/payments", _ct);
        Assert.Equal("auth.admin_inactive", (await payments.ReadProblemAsync(HttpStatusCode.Unauthorized, _ct)).GetProperty("code").GetString());
    }

    [Fact]
    public async Task Five_wrong_passwords_lock_an_admin_until_the_owner_resets_it()
    {
        using var owner = await OwnerAsync();
        var (id, email) = await NewAdminAsync(owner);
        using var client = factory.CreateClient();

        for (var i = 0; i < AdminLockout.MaxFailedAttempts; i++)
        {
            using var wrong = await client.PostAsJsonAsync("/api/v1/admin/auth/login", new AdminLoginRequest(email, "wrong-password"), TestClient.Json, _ct);
            Assert.Equal(HttpStatusCode.Unauthorized, wrong.StatusCode);
        }

        // Locked: even the right password is refused.
        using var locked = await client.PostAsJsonAsync("/api/v1/admin/auth/login", new AdminLoginRequest(email, AdminPassword), TestClient.Json, _ct);
        Assert.Equal("auth.account_locked", (await locked.ReadProblemAsync(HttpStatusCode.TooManyRequests, _ct)).GetProperty("code").GetString());
        Assert.True(await InDbAsync(db => db.AuditLogs.AnyAsync(l => l.Action == "admin.locked" && l.EntityId == id.ToString(), _ct)));

        (await owner.PostAsJsonAsync($"/api/v1/admin/accounts/{id}/reset-password", new ResetAdminPasswordRequest("An0ther-Passw0rd!7"), TestClient.Json, _ct))
            .EnsureSuccessStatusCode();
        await client.LoginAdminAsync(email, "An0ther-Passw0rd!7", _ct);
    }

    [Fact]
    public async Task A_right_password_resets_the_wrong_password_count()
    {
        using var owner = await OwnerAsync();
        var (_, email) = await NewAdminAsync(owner);
        using var client = factory.CreateClient();

        for (var round = 0; round < 2; round++)
        {
            for (var i = 0; i < AdminLockout.MaxFailedAttempts - 1; i++)
            {
                await client.PostAsJsonAsync("/api/v1/admin/auth/login", new AdminLoginRequest(email, "wrong-password"), TestClient.Json, _ct);
            }

            await client.LoginAdminAsync(email, AdminPassword, _ct);
        }
    }

    [Fact]
    public async Task Responses_carry_security_headers()
    {
        using var client = factory.CreateClient();
        using var response = await client.GetAsync("/api/v1/health", _ct);

        Assert.Equal("nosniff", response.Headers.GetValues("X-Content-Type-Options").Single());
        Assert.Equal("DENY", response.Headers.GetValues("X-Frame-Options").Single());
        Assert.Equal("no-referrer", response.Headers.GetValues("Referrer-Policy").Single());
        Assert.Equal("frame-ancestors 'none'", response.Headers.GetValues("Content-Security-Policy").Single());
    }

    [Fact]
    public async Task Json_responses_are_compressed_when_the_client_accepts_it()
    {
        using var client = factory.CreateClient();
        using var request = new HttpRequestMessage(HttpMethod.Get, "/api/v1/poojas");
        request.Headers.AcceptEncoding.ParseAdd("br");
        using var response = await client.SendAsync(request, _ct);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Contains("br", response.Content.Headers.ContentEncoding);
    }

    [Fact]
    public async Task Stored_webhooks_keep_no_payer_contact_or_card_details()
    {
        var eventId = "evt_pii_" + Guid.NewGuid().ToString("N");
        var json = JsonSerializer.Serialize(new
        {
            entity = "event",
            account_id = "acc_I",
            @event = "payment.failed",
            contains = (string[])["payment"],
            payload = new
            {
                payment = new
                {
                    entity = new
                    {
                        id = "pay_" + Guid.NewGuid().ToString("N")[..14], entity = "payment", amount = 100, currency = "INR", status = "failed",
                        order_id = "order_unknown", method = "card", captured = false, email = "ravi@example.com", contact = "+919876543210",
                        vpa = "ravi@okbank", card = new { last4 = "1111", network = "Visa", name = "Ravi Kumar" }, created_at = 1765000000,
                    },
                },
            },
            created_at = 1765000000,
        });

        using var client = factory.CreateClient();
        using var request = new HttpRequestMessage(HttpMethod.Post, "/api/v1/webhooks/razorpay") { Content = new StringContent(json, Encoding.UTF8, "application/json") };
        request.Headers.Add("X-Razorpay-Signature", RazorpaySignature.Compute(Encoding.UTF8.GetBytes(json), ApiFactory.RazorpayWebhookSecret));
        request.Headers.Add("x-razorpay-event-id", eventId);
        using var response = await client.SendAsync(request, _ct);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var stored = await InDbAsync(db => db.WebhookEvents.AsNoTracking().Where(e => e.EventId == eventId).Select(e => e.PayloadJson).SingleAsync(_ct));
        Assert.DoesNotContain("ravi@example.com", stored, StringComparison.Ordinal);
        Assert.DoesNotContain("9876543210", stored, StringComparison.Ordinal);
        Assert.DoesNotContain("ravi@okbank", stored, StringComparison.Ordinal);
        Assert.DoesNotContain("1111", stored, StringComparison.Ordinal);
        Assert.Contains("\"method\":\"card\"", stored, StringComparison.Ordinal);
    }
}
