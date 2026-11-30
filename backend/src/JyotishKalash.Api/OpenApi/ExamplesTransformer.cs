using System.Text.Json.Nodes;
using JyotishKalash.Api.Contracts;
using JyotishKalash.Application.Admin;
using JyotishKalash.Application.Auth;
using JyotishKalash.Application.Common;
using JyotishKalash.Application.Places;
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

    private static readonly Dictionary<Type, Func<JsonNode>> Examples = new()
    {
        [typeof(HealthResponse)] = () => new JsonObject { ["status"] = "ok", ["version"] = "0.1.0", ["time"] = Time },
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
            ["id"] = Uuid, ["phoneNumber"] = "+919876543210", ["name"] = "Priya Sharma", ["email"] = "priya@example.com",
            ["gender"] = "female", ["preferredLanguage"] = "hi", ["profileComplete"] = true,
        },
        [typeof(UpdateMeRequest)] = () => new JsonObject
        {
            ["name"] = "Priya Sharma", ["email"] = "priya@example.com", ["gender"] = "female", ["preferredLanguage"] = "hi",
        },
        [typeof(BirthProfileRequest)] = () => BirthProfileBody.DeepClone(),
        [typeof(BirthProfileDto)] = () => WithId(BirthProfileBody),
        [typeof(AddressRequest)] = () => AddressBody.DeepClone(),
        [typeof(AddressDto)] = () => WithId(AddressBody),
        [typeof(PlaceDto)] = () => new JsonObject
        {
            ["id"] = 1267995, ["name"] = "Kanpur", ["district"] = "Kanpur Nagar", ["state"] = "Uttar Pradesh", ["country"] = "India",
            ["latitude"] = 26.46523, ["longitude"] = 80.34975, ["timeZoneId"] = "Asia/Kolkata",
            ["displayName"] = "Kanpur, Kanpur Nagar, Uttar Pradesh",
        },
        [typeof(AdminUserListItem)] = () => new JsonObject
        {
            ["id"] = Uuid, ["phoneNumber"] = "+919876543210", ["name"] = "Priya Sharma", ["status"] = "active",
            ["createdAt"] = Time, ["lastLoginAt"] = Time,
        },
        [typeof(PagedResult<AdminUserListItem>)] = () => new JsonObject
        {
            ["items"] = new JsonArray(new JsonObject
            {
                ["id"] = Uuid, ["phoneNumber"] = "+919876543210", ["name"] = "Priya Sharma", ["status"] = "active",
                ["createdAt"] = Time, ["lastLoginAt"] = Time,
            }),
            ["page"] = 1, ["pageSize"] = 20, ["totalCount"] = 1,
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

        return Task.CompletedTask;
    }

    private static JsonObject AdminProfile() => new()
    {
        ["id"] = Uuid, ["name"] = "Owner", ["email"] = "owner@example.com", ["role"] = "owner", ["astrologerId"] = null,
    };

    private static JsonObject WithId(JsonObject body)
    {
        var copy = (JsonObject)body.DeepClone();
        copy.Insert(0, "id", Uuid);
        return copy;
    }
}
