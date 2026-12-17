using System.Text.Json.Nodes;
using JyotishKalash.Api.Contracts;
using JyotishKalash.Application.Admin;
using JyotishKalash.Application.Astrologers;
using JyotishKalash.Application.Auth;
using JyotishKalash.Application.Common;
using JyotishKalash.Application.Places;
using JyotishKalash.Application.Settings;
using JyotishKalash.Application.Uploads;
using JyotishKalash.Application.Users;
using Microsoft.AspNetCore.OpenApi;
using Microsoft.OpenApi;

namespace JyotishKalash.Api.OpenApi;

/// <summary>Attaches a JSON example to request/response schemas so Swagger UI shows realistic payloads.</summary>
public sealed class ExamplesTransformer : IOpenApiSchemaTransformer
{
    private const string Uuid = "0193a8f2-5c1e-7b3a-9d4e-2f6a8b1c3d5e";
    private const string Time = "2026-11-30T10:15:00+00:00";

    private static readonly JsonObject Tokens = new()
    {
        ["accessToken"] = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
        ["accessTokenExpiresAt"] = "2026-11-30T10:30:00+00:00",
        ["refreshToken"] = "kq3Z0d0bB5m9rXc7tV2yH8wP4nL6sJ1fA0eQ9uR3iKo",
        ["refreshTokenExpiresAt"] = "2026-12-30T10:15:00+00:00",
    };

    private static readonly JsonObject BirthProfileBody = new()
    {
        ["label"] = "Self",
        ["name"] = "Priya Sharma",
        ["gender"] = "female",
        ["birthDate"] = "1994-08-17",
        ["birthTime"] = "14:35:00",
        ["timeUnknown"] = false,
        ["placeName"] = "Kanpur, Kanpur Nagar, Uttar Pradesh",
        ["latitude"] = 26.46523,
        ["longitude"] = 80.34975,
        ["timeZoneId"] = "Asia/Kolkata",
        ["isPrimary"] = true,
    };

    private static readonly JsonObject AddressBody = new()
    {
        ["name"] = "Priya Sharma",
        ["phone"] = "+919876543210",
        ["line1"] = "12/4 Civil Lines",
        ["line2"] = "Near Phool Bagh",
        ["city"] = "Kanpur",
        ["state"] = "Uttar Pradesh",
        ["pincode"] = "208001",
        ["landmark"] = "Opposite GPO",
        ["isDefault"] = true,
    };

    private const string PhotoUrl = "http://127.0.0.1:10000/devstoreaccount1/media/images/2026/12/0193a8f25c1e7b3a9d4e2f6a8b1c3d5e.jpg";

    private static readonly JsonObject AstrologerBody = new()
    {
        ["displayNameEn"] = "Pt. Ramesh Shastri",
        ["displayNameHi"] = "पं. रमेश शास्त्री",
        ["bioEn"] = "Vedic astrologer with 20 years of experience in kundli reading and matching.",
        ["bioHi"] = "कुंडली विश्लेषण और मिलान में 20 वर्षों का अनुभव रखने वाले वैदिक ज्योतिषी।",
        ["photoUrl"] = PhotoUrl,
        ["languages"] = new JsonArray("hi", "en"),
    };

    private static readonly JsonObject SettingsBody = new()
    {
        ["supportPhone"] = "+919876543210",
        ["supportEmail"] = "support@example.com",
        ["supportWhatsApp"] = "+919876543210",
        ["playStoreUrl"] = "https://play.google.com/store/apps/details?id=com.jyotishkalash.app",
        ["websiteUrl"] = "https://example.com",
        ["privacyPolicyUrl"] = "https://example.com/privacy",
        ["termsUrl"] = "https://example.com/terms",
        ["maintenanceEnabled"] = false,
        ["maintenanceMessageEn"] = null,
        ["maintenanceMessageHi"] = null,
        ["minAppVersion"] = "1.0.0",
    };

    private static readonly JsonObject AuditItem = new()
    {
        ["id"] = 1042,
        ["createdAt"] = Time,
        ["actorType"] = "admin",
        ["actorId"] = Uuid,
        ["actorName"] = "Owner",
        ["action"] = "user.block",
        ["entityType"] = "User",
        ["entityId"] = Uuid,
        ["dataJson"] = null,
    };

    private static readonly JsonObject AdminAccount = new()
    {
        ["id"] = Uuid,
        ["name"] = "Pt. Ramesh Shastri",
        ["email"] = "astrologer@example.com",
        ["role"] = "astrologer",
        ["astrologerId"] = Uuid,
        ["isActive"] = true,
        ["createdAt"] = Time,
        ["lastLoginAt"] = Time,
    };

    private static readonly Dictionary<Type, Func<JsonNode>> Examples = new()
    {
        [typeof(UpdateAstrologerRequest)] = () => AstrologerBody.DeepClone(),
        [typeof(AstrologerDto)] = () =>
        {
            var copy = WithId(AstrologerBody);
            copy["isActive"] = true;
            return copy;
        },
        [typeof(UploadResultDto)] = () => new JsonObject
        {
            ["url"] = PhotoUrl,
            ["contentType"] = "image/jpeg",
            ["width"] = 1200,
            ["height"] = 1600,
            ["sizeBytes"] = 248311,
        },
        [typeof(AppSettingsDto)] = () => SettingsBody.DeepClone(),
        [typeof(AppConfigDto)] = () => new JsonObject
        {
            ["support"] = new JsonObject { ["phone"] = "+919876543210", ["email"] = "support@example.com", ["whatsApp"] = "+919876543210" },
            ["links"] = new JsonObject
            {
                ["playStore"] = "https://play.google.com/store/apps/details?id=com.jyotishkalash.app",
                ["website"] = "https://example.com",
                ["privacyPolicy"] = "https://example.com/privacy",
                ["terms"] = "https://example.com/terms",
            },
            ["maintenance"] = new JsonObject { ["enabled"] = false, ["messageEn"] = null, ["messageHi"] = null },
            ["minAppVersion"] = "1.0.0",
        },
        [typeof(AdminAccountDto)] = () => AdminAccount.DeepClone(),
        [typeof(CreateAdminAccountRequest)] = () => new JsonObject
        {
            ["name"] = "Pt. Ramesh Shastri",
            ["email"] = "astrologer@example.com",
            ["role"] = "astrologer",
            ["password"] = "a long initial password",
        },
        [typeof(ResetAdminPasswordRequest)] = () => new JsonObject { ["password"] = "a new long password" },
        [typeof(AuditLogItem)] = () => AuditItem.DeepClone(),
        [typeof(PagedResult<AuditLogItem>)] = () => new JsonObject
        {
            ["items"] = new JsonArray(AuditItem.DeepClone()),
            ["page"] = 1,
            ["pageSize"] = 50,
            ["totalCount"] = 1,
        },
        [typeof(AuditLogFilters)] = () => new JsonObject
        {
            ["actions"] = new JsonArray("admin.login", "astrologer.update", "settings.update", "user.block"),
            ["entityTypes"] = new JsonArray("AdminUser", "AppSettings", "Astrologer", "User"),
        },
        [typeof(HealthResponse)] = () => new JsonObject { ["status"] = "ok", ["version"] = "0.1.0", ["time"] = Time },
        [typeof(ReadinessResponse)] = () => new JsonObject
        {
            ["status"] = "degraded",
            ["version"] = "0.1.0",
            ["checks"] = new JsonObject
            {
                ["database"] = new JsonObject { ["status"] = "healthy", ["durationMs"] = 3.2, ["description"] = null },
                ["vedastro"] = new JsonObject { ["status"] = "degraded", ["durationMs"] = 5004.1, ["description"] = "VedAstro is not reachable; cached charts still work." },
            },
        },
        [typeof(FirebaseLoginRequest)] = () => new JsonObject { ["idToken"] = "eyJhbGciOiJSUzI1NiIsImtpZCI6Ij..." },
        [typeof(RefreshRequest)] = () => new JsonObject { ["refreshToken"] = "kq3Z0d0bB5m9rXc7tV2yH8wP4nL6sJ1fA0eQ9uR3iKo" },
        [typeof(LogoutRequest)] = () => new JsonObject { ["refreshToken"] = "kq3Z0d0bB5m9rXc7tV2yH8wP4nL6sJ1fA0eQ9uR3iKo" },
        [typeof(AdminLoginRequest)] = () => new JsonObject { ["email"] = "owner@example.com", ["password"] = "correct horse battery staple" },
        [typeof(AuthTokens)] = () => Tokens.DeepClone(),
        [typeof(FirebaseLoginResponse)] = () => new JsonObject { ["tokens"] = Tokens.DeepClone(), ["isNewUser"] = true, ["profileComplete"] = false },
        [typeof(AdminProfileDto)] = () => AdminProfile(),
        [typeof(AdminLoginResponse)] = () => new JsonObject { ["tokens"] = Tokens.DeepClone(), ["admin"] = AdminProfile() },
        [typeof(MeDto)] = () => new JsonObject
        {
            ["id"] = Uuid,
            ["phoneNumber"] = "+919876543210",
            ["name"] = "Priya Sharma",
            ["email"] = "priya@example.com",
            ["gender"] = "female",
            ["preferredLanguage"] = "hi",
            ["profileComplete"] = true,
            ["photoUrl"] = null,
        },
        [typeof(UpdateMeRequest)] = () => new JsonObject
        {
            ["name"] = "Priya Sharma",
            ["email"] = "priya@example.com",
            ["gender"] = "female",
            ["preferredLanguage"] = "hi",
        },
        [typeof(BirthProfileRequest)] = () => BirthProfileBody.DeepClone(),
        [typeof(BirthProfileDto)] = () => WithId(BirthProfileBody),
        [typeof(AddressRequest)] = () => AddressBody.DeepClone(),
        [typeof(AddressDto)] = () => WithId(AddressBody),
        [typeof(PlaceDto)] = () => new JsonObject
        {
            ["id"] = 1267995,
            ["name"] = "Kanpur",
            ["district"] = "Kanpur Nagar",
            ["state"] = "Uttar Pradesh",
            ["country"] = "India",
            ["latitude"] = 26.46523,
            ["longitude"] = 80.34975,
            ["timeZoneId"] = "Asia/Kolkata",
            ["displayName"] = "Kanpur, Kanpur Nagar, Uttar Pradesh",
        },
        [typeof(AdminUserListItem)] = () => new JsonObject
        {
            ["id"] = Uuid,
            ["phoneNumber"] = "+919876543210",
            ["name"] = "Priya Sharma",
            ["status"] = "active",
            ["createdAt"] = Time,
            ["lastLoginAt"] = Time,
        },
        [typeof(PagedResult<AdminUserListItem>)] = () => new JsonObject
        {
            ["items"] = new JsonArray(new JsonObject
            {
                ["id"] = Uuid,
                ["phoneNumber"] = "+919876543210",
                ["name"] = "Priya Sharma",
                ["status"] = "active",
                ["createdAt"] = Time,
                ["lastLoginAt"] = Time,
            }),
            ["page"] = 1,
            ["pageSize"] = 20,
            ["totalCount"] = 1,
        },
    };

    public Task TransformAsync(OpenApiSchema schema, OpenApiSchemaTransformerContext context, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(schema);
        ArgumentNullException.ThrowIfNull(context);

        if (Examples.TryGetValue(context.JsonTypeInfo.Type, out var example))
        {
            schema.Examples = [example()];
        }
        else if (AstrologyExamples.TryGet(context.JsonTypeInfo.Type, out var astrology))
        {
            schema.Examples = [astrology!];
        }
        else if (ConsultationExamples.TryGet(context.JsonTypeInfo.Type, out var consultation))
        {
            schema.Examples = [consultation!];
        }
        else if (PaymentExamples.TryGet(context.JsonTypeInfo.Type, out var payment))
        {
            schema.Examples = [payment!];
        }
        else if (NotificationExamples.TryGet(context.JsonTypeInfo.Type, out var notification))
        {
            schema.Examples = [notification!];
        }
        else if (ShopExamples.TryGet(context.JsonTypeInfo.Type, out var shop))
        {
            schema.Examples = [shop!];
        }
        else if (PoojaExamples.TryGet(context.JsonTypeInfo.Type, out var pooja))
        {
            schema.Examples = [pooja!];
        }

        return Task.CompletedTask;
    }

    private static JsonObject AdminProfile() => new()
    {
        ["id"] = Uuid,
        ["name"] = "Owner",
        ["email"] = "owner@example.com",
        ["role"] = "owner",
        ["astrologerId"] = null,
    };

    private static JsonObject WithId(JsonObject body)
    {
        var copy = (JsonObject)body.DeepClone();
        copy.Insert(0, "id", Uuid);
        return copy;
    }
}
