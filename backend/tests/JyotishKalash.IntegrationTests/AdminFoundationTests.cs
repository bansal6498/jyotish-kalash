using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using JyotishKalash.Application.Admin;
using JyotishKalash.Application.Astrologers;
using JyotishKalash.Application.Auth;
using JyotishKalash.Application.Common;
using JyotishKalash.Application.Settings;
using JyotishKalash.Application.Uploads;
using JyotishKalash.Domain.Admins;
using JyotishKalash.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using SkiaSharp;

namespace JyotishKalash.IntegrationTests;

/// <summary>Sub-phase 1.4: astrologer profile, uploads, settings, /app-config, admin accounts and the audit log.</summary>
public sealed class AdminFoundationTests(ApiFactory factory)
{
    private readonly CancellationToken _ct = TestContext.Current.CancellationToken;

    // ---------- Astrologer profile + uploads ----------

    [Fact]
    public async Task Upload_ResizesToJpeg_ServesFromBlobStorage_AndIsAudited()
    {
        using var admin = await AdminAsync(ApiFactory.AstrologerEmail, ApiFactory.AstrologerPassword);

        using var response = await admin.PostAsync(new Uri("/api/v1/admin/uploads", UriKind.Relative), ImageForm(Png(2400, 1200), "image/png"), _ct);

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var upload = (await response.Content.ReadFromJsonAsync<UploadResultDto>(TestClient.Json, _ct))!;
        Assert.Equal((1600, 800), (upload.Width, upload.Height));
        Assert.Equal("image/jpeg", upload.ContentType);

        // The URL is anonymous-readable (as the app and admin load it).
        using var http = new HttpClient();
        using var blob = await http.GetAsync(new Uri(upload.Url), _ct);
        Assert.Equal(HttpStatusCode.OK, blob.StatusCode);
        Assert.Equal("image/jpeg", blob.Content.Headers.ContentType?.MediaType);
        using var decoded = SKBitmap.Decode(await blob.Content.ReadAsByteArrayAsync(_ct));
        Assert.Equal(1600, decoded.Width);

        Assert.Contains("upload.create", await AuditActionsAsync("Upload", null));
    }

    [Fact]
    public async Task Upload_RejectsNonImages_WrongTypes_AndLargeFiles()
    {
        using var admin = await AdminAsync(ApiFactory.OwnerEmail, ApiFactory.OwnerPassword);

        using var fake = await admin.PostAsync(new Uri("/api/v1/admin/uploads", UriKind.Relative), ImageForm("not an image"u8.ToArray(), "image/png"), _ct);
        Assert.Equal("upload.invalid_image", (await fake.ReadProblemAsync(HttpStatusCode.BadRequest, _ct)).GetProperty("code").GetString());

        using var text = await admin.PostAsync(new Uri("/api/v1/admin/uploads", UriKind.Relative), ImageForm("hello"u8.ToArray(), "text/plain"), _ct);
        Assert.Equal(HttpStatusCode.UnsupportedMediaType, text.StatusCode);

        var big = new byte[(int)UploadService.MaxBytes + 1];
        using var tooLarge = await admin.PostAsync(new Uri("/api/v1/admin/uploads", UriKind.Relative), ImageForm(big, "image/jpeg"), _ct);
        Assert.Equal(HttpStatusCode.RequestEntityTooLarge, tooLarge.StatusCode);
    }

    [Fact]
    public async Task Upload_RequiresAdminToken()
    {
        using var user = factory.CreateClient();
        user.WithToken((await user.LoginUserAsync(TestClient.UniquePhone(), _ct)).Tokens.AccessToken);

        using var response = await user.PostAsync(new Uri("/api/v1/admin/uploads", UriKind.Relative), ImageForm(Png(10, 10), "image/png"), _ct);

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }

    [Fact]
    public async Task Astrologer_GetAndUpdate_WithUploadedPhoto_IsAudited()
    {
        using var admin = await AdminAsync(ApiFactory.AstrologerEmail, ApiFactory.AstrologerPassword);
        using var uploadResponse = await admin.PostAsync(new Uri("/api/v1/admin/uploads", UriKind.Relative), ImageForm(Png(400, 400), "image/png"), _ct);
        var upload = (await uploadResponse.Content.ReadFromJsonAsync<UploadResultDto>(TestClient.Json, _ct))!;

        var request = new UpdateAstrologerRequest("Pt. Test Shastri", "पं. टेस्ट शास्त्री", "Bio", "परिचय", upload.Url, ["hi", "en", "hi"]);
        using var put = await admin.PutAsJsonAsync("/api/v1/admin/astrologer", request, TestClient.Json, _ct);
        Assert.Equal(HttpStatusCode.OK, put.StatusCode);

        var saved = await admin.GetFromJsonAsync<AstrologerDto>("/api/v1/admin/astrologer", TestClient.Json, _ct);
        Assert.Equal("Pt. Test Shastri", saved!.DisplayNameEn);
        Assert.Equal(upload.Url, saved.PhotoUrl);
        Assert.Equal(["hi", "en"], saved.Languages);

        // The owner sees the same (only) astrologer.
        using var owner = await AdminAsync(ApiFactory.OwnerEmail, ApiFactory.OwnerPassword);
        var ownerView = await owner.GetFromJsonAsync<AstrologerDto>("/api/v1/admin/astrologer", TestClient.Json, _ct);
        Assert.Equal(saved.Id, ownerView!.Id);

        Assert.Contains("astrologer.update", await AuditActionsAsync("Astrologer", saved.Id.ToString()));
    }

    [Fact]
    public async Task Astrologer_Update_RejectsForeignPhotoUrl_AndUnknownLanguage()
    {
        using var admin = await AdminAsync(ApiFactory.OwnerEmail, ApiFactory.OwnerPassword);
        var request = new UpdateAstrologerRequest("Name", "नाम", null, null, "https://evil.example.com/x.jpg", ["xx"]);

        using var response = await admin.PutAsJsonAsync("/api/v1/admin/astrologer", request, TestClient.Json, _ct);

        var errors = (await response.ReadProblemAsync(HttpStatusCode.BadRequest, _ct)).GetProperty("errors");
        Assert.True(errors.TryGetProperty("photoUrl", out _));
        Assert.True(errors.TryGetProperty("languages[0]", out _));
    }

    // ---------- Settings + /app-config ----------

    [Fact]
    public async Task Settings_OwnerOnly()
    {
        using var astrologer = await AdminAsync(ApiFactory.AstrologerEmail, ApiFactory.AstrologerPassword);

        using var get = await astrologer.GetAsync(new Uri("/api/v1/admin/settings", UriKind.Relative), _ct);
        using var put = await astrologer.PutAsJsonAsync("/api/v1/admin/settings", EmptySettings(), TestClient.Json, _ct);

        Assert.Equal(HttpStatusCode.Forbidden, get.StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, put.StatusCode);
    }

    [Fact]
    public async Task Settings_Save_NormalisesPhone_ShowsInPublicAppConfig_AndIsAudited()
    {
        using var owner = await AdminAsync(ApiFactory.OwnerEmail, ApiFactory.OwnerPassword);
        var request = EmptySettings() with
        {
            SupportPhone = "098765 43210",
            SupportEmail = "Help@Example.com",
            PrivacyPolicyUrl = "https://example.com/privacy",
            MinAppVersion = "1.2.0",
        };

        using var put = await owner.PutAsJsonAsync("/api/v1/admin/settings", request, TestClient.Json, _ct);
        var saved = (await put.Content.ReadFromJsonAsync<AppSettingsDto>(TestClient.Json, _ct))!;
        Assert.Equal("+919876543210", saved.SupportPhone);
        Assert.Equal("help@example.com", saved.SupportEmail);

        using var anonymous = factory.CreateClient();
        var config = await anonymous.GetFromJsonAsync<AppConfigDto>("/api/v1/app-config", TestClient.Json, _ct);
        Assert.Equal("+919876543210", config!.Support.Phone);
        Assert.Equal("https://example.com/privacy", config.Links.PrivacyPolicy);
        Assert.Equal("1.2.0", config.MinAppVersion);

        Assert.Contains("settings.update", await AuditActionsAsync("AppSettings", null));
    }

    [Fact]
    public async Task Settings_Validation()
    {
        using var owner = await AdminAsync(ApiFactory.OwnerEmail, ApiFactory.OwnerPassword);
        var request = EmptySettings() with
        {
            SupportPhone = "12345",
            WebsiteUrl = "http://insecure.example.com",
            MaintenanceEnabled = true,
            MinAppVersion = "v1",
        };

        using var response = await owner.PutAsJsonAsync("/api/v1/admin/settings", request, TestClient.Json, _ct);

        var errors = (await response.ReadProblemAsync(HttpStatusCode.BadRequest, _ct)).GetProperty("errors");
        foreach (var field in new[] { "supportPhone", "websiteUrl", "maintenanceMessageEn", "maintenanceMessageHi", "minAppVersion" })
        {
            Assert.True(errors.TryGetProperty(field, out _), field);
        }
    }

    // ---------- Admin accounts ----------

    [Fact]
    public async Task Accounts_OwnerOnly_ButEveryAdminCanReadMe()
    {
        using var astrologer = await AdminAsync(ApiFactory.AstrologerEmail, ApiFactory.AstrologerPassword);

        using var list = await astrologer.GetAsync(new Uri("/api/v1/admin/accounts", UriKind.Relative), _ct);
        using var audit = await astrologer.GetAsync(new Uri("/api/v1/admin/audit", UriKind.Relative), _ct);
        var me = await astrologer.GetFromJsonAsync<AdminProfileDto>("/api/v1/admin/me", TestClient.Json, _ct);

        Assert.Equal(HttpStatusCode.Forbidden, list.StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, audit.StatusCode);
        Assert.Equal(AdminRole.Astrologer, me!.Role);
    }

    [Fact]
    public async Task Accounts_Create_ResetPassword_Deactivate_Activate_AllAudited()
    {
        using var owner = await AdminAsync(ApiFactory.OwnerEmail, ApiFactory.OwnerPassword);
        var email = $"helper-{Guid.NewGuid():N}@test.local";

        using var create = await owner.PostAsJsonAsync("/api/v1/admin/accounts",
            new CreateAdminAccountRequest("Helper", email, AdminRole.Astrologer, "first-password-123"), TestClient.Json, _ct);
        Assert.Equal(HttpStatusCode.Created, create.StatusCode);
        var account = (await create.Content.ReadFromJsonAsync<AdminAccountDto>(TestClient.Json, _ct))!;
        Assert.NotNull(account.AstrologerId);

        using var duplicate = await owner.PostAsJsonAsync("/api/v1/admin/accounts",
            new CreateAdminAccountRequest("Helper", email.ToUpperInvariant(), AdminRole.Owner, "first-password-123"), TestClient.Json, _ct);
        Assert.Equal(HttpStatusCode.Conflict, duplicate.StatusCode);

        using var client = factory.CreateClient();
        var login = await client.LoginAdminAsync(email, "first-password-123", _ct);

        // Reset: old password stops working, existing sessions are revoked.
        using var reset = await owner.PostAsJsonAsync($"/api/v1/admin/accounts/{account.Id}/reset-password",
            new ResetAdminPasswordRequest("second-password-456"), TestClient.Json, _ct);
        Assert.Equal(HttpStatusCode.NoContent, reset.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await LoginStatusAsync(email, "first-password-123")));
        using var staleRefresh = await client.PostAsJsonAsync("/api/v1/admin/auth/refresh", new RefreshRequest(login.Tokens.RefreshToken), _ct);
        Assert.Equal(HttpStatusCode.Unauthorized, staleRefresh.StatusCode);
        Assert.Equal(HttpStatusCode.OK, await LoginStatusAsync(email, "second-password-456"));

        // Deactivate: cannot sign in, /admin/me says 401.
        var second = await client.LoginAdminAsync(email, "second-password-456", _ct);
        using var deactivate = await owner.PostAsync(new Uri($"/api/v1/admin/accounts/{account.Id}/deactivate", UriKind.Relative), null, _ct);
        Assert.False((await deactivate.Content.ReadFromJsonAsync<AdminAccountDto>(TestClient.Json, _ct))!.IsActive);
        Assert.Equal(HttpStatusCode.Unauthorized, await LoginStatusAsync(email, "second-password-456"));
        client.WithToken(second.Tokens.AccessToken);
        using var me = await client.GetAsync(new Uri("/api/v1/admin/me", UriKind.Relative), _ct);
        Assert.Equal(HttpStatusCode.Unauthorized, me.StatusCode);

        using var activate = await owner.PostAsync(new Uri($"/api/v1/admin/accounts/{account.Id}/activate", UriKind.Relative), null, _ct);
        Assert.Equal(HttpStatusCode.OK, activate.StatusCode);
        Assert.Equal(HttpStatusCode.OK, await LoginStatusAsync(email, "second-password-456"));

        var actions = await AuditActionsAsync("AdminUser", account.Id.ToString());
        foreach (var action in new[] { "admin.create", "admin.reset_password", "admin.deactivate", "admin.activate" })
        {
            Assert.Contains(action, actions);
        }
    }

    [Fact]
    public async Task Accounts_OwnerCannotDeactivateSelf_AndShortPasswordsAreRejected()
    {
        using var owner = await AdminAsync(ApiFactory.OwnerEmail, ApiFactory.OwnerPassword);
        var me = await owner.GetFromJsonAsync<AdminProfileDto>("/api/v1/admin/me", TestClient.Json, _ct);

        using var self = await owner.PostAsync(new Uri($"/api/v1/admin/accounts/{me!.Id}/deactivate", UriKind.Relative), null, _ct);
        using var weak = await owner.PostAsJsonAsync("/api/v1/admin/accounts",
            new CreateAdminAccountRequest("X", "not-an-email", AdminRole.Owner, "short"), TestClient.Json, _ct);

        Assert.Equal("admin.cannot_deactivate_self", (await self.ReadProblemAsync(HttpStatusCode.Conflict, _ct)).GetProperty("code").GetString());
        var errors = (await weak.ReadProblemAsync(HttpStatusCode.BadRequest, _ct)).GetProperty("errors");
        Assert.True(errors.TryGetProperty("password", out _));
        Assert.True(errors.TryGetProperty("email", out _));
        Assert.True(errors.TryGetProperty("name", out _));
    }

    // ---------- Audit log ----------

    [Fact]
    public async Task Audit_ListsEntries_WithFilters_AndActorNames()
    {
        using var owner = await AdminAsync(ApiFactory.OwnerEmail, ApiFactory.OwnerPassword);
        using var _ = await owner.PutAsJsonAsync("/api/v1/admin/settings", EmptySettings(), TestClient.Json, _ct);

        var page = await owner.GetFromJsonAsync<PagedResult<AuditLogItem>>(
            "/api/v1/admin/audit?action=settings.update&page=1&pageSize=5", TestClient.Json, _ct);
        var filters = await owner.GetFromJsonAsync<AuditLogFilters>("/api/v1/admin/audit/filters", TestClient.Json, _ct);

        Assert.NotEmpty(page!.Items);
        Assert.All(page.Items, i => Assert.Equal("settings.update", i.Action));
        Assert.Equal("Owner", page.Items[0].ActorName);
        Assert.Contains("settings.update", filters!.Actions);
        Assert.Contains("AppSettings", filters.EntityTypes);

        using var bad = await owner.GetAsync(new Uri("/api/v1/admin/audit?from=2026-12-02T00:00:00Z&to=2026-12-01T00:00:00Z", UriKind.Relative), _ct);
        Assert.Equal(HttpStatusCode.BadRequest, bad.StatusCode);
    }

    // ---------- helpers ----------

    private static AppSettingsDto EmptySettings() => new(null, null, null, null, null, null, null, false, null, null, null);

    private async Task<HttpClient> AdminAsync(string email, string password)
    {
        var client = factory.CreateClient();
        var login = await client.LoginAdminAsync(email, password, _ct);
        return client.WithToken(login.Tokens.AccessToken);
    }

    private async Task<HttpStatusCode> LoginStatusAsync(string email, string password)
    {
        using var client = factory.CreateClient();
        using var response = await client.PostAsJsonAsync("/api/v1/admin/auth/login", new AdminLoginRequest(email, password), _ct);
        return response.StatusCode;
    }

    private async Task<List<string>> AuditActionsAsync(string entityType, string? entityId)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        return await db.AuditLogs
            .Where(a => a.EntityType == entityType && (entityId == null || a.EntityId == entityId))
            .Select(a => a.Action)
            .ToListAsync(_ct);
    }

    private static MultipartFormDataContent ImageForm(byte[] bytes, string contentType)
    {
        var file = new ByteArrayContent(bytes);
        file.Headers.ContentType = new MediaTypeHeaderValue(contentType);
        return new MultipartFormDataContent { { file, "file", "photo" } };
    }

    private static byte[] Png(int width, int height)
    {
        using var bitmap = new SKBitmap(width, height);
        using (var canvas = new SKCanvas(bitmap))
        {
            canvas.Clear(SKColors.Orange);
        }

        using var data = bitmap.Encode(SKEncodedImageFormat.Png, 100);
        return data.ToArray();
    }
}
