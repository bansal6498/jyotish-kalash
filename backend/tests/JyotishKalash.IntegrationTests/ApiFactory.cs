using JyotishKalash.Application.Astrology;
using JyotishKalash.Application.Auth;
using JyotishKalash.Application.Common;
using JyotishKalash.Application.Notifications;
using JyotishKalash.Application.Payments;
using JyotishKalash.Domain.Places;
using JyotishKalash.Infrastructure.Persistence;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Testcontainers.Azurite;
using Testcontainers.MsSql;

[assembly: AssemblyFixture(typeof(JyotishKalash.IntegrationTests.ApiFactory))]

namespace JyotishKalash.IntegrationTests;

/// <summary>
/// The real API against a throw-away SQL Server container (one per test run), with Firebase replaced by
/// <see cref="FakeFirebaseVerifier"/>. Tests use unique phone numbers so they don't interfere.
/// </summary>
public sealed class ApiFactory : WebApplicationFactory<Program>, IAsyncLifetime
{
    public const string OwnerEmail = "owner@test.local";
    public const string OwnerPassword = "owner-password-123";
    public const string AstrologerEmail = "astrologer@test.local";
    public const string AstrologerPassword = "astrologer-password-123";

    private readonly MsSqlContainer _sql = new MsSqlBuilder("mcr.microsoft.com/mssql/server:2022-latest").Build();

    private readonly AzuriteContainer _azurite = new AzuriteBuilder("mcr.microsoft.com/azure-storage/azurite:latest")
        .WithInMemoryPersistence()
        .Build();

    public const string RazorpayKeyId = "rzp_test_integration";
    public const string RazorpayKeySecret = "integration-key-secret";
    public const string RazorpayWebhookSecret = "integration-webhook-secret";

    public FakeAstrologyProvider Astrology { get; } = new();

    public FakeRazorpayClient Razorpay { get; } = new();

    public FakePushSender Push { get; } = new();

    public FakeFirebaseUserDeleter FirebaseUsers { get; } = new();

    public FakeEmailSender Email { get; } = new();

    public async ValueTask InitializeAsync()
    {
        await Task.WhenAll(_sql.StartAsync(), _azurite.StartAsync());

        // Building the server runs migrations + seeding (Program.cs).
        _ = Server;

        using var scope = Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        db.Places.AddRange(
            new Place { Id = 1267995, Name = "Kanpur", AsciiName = "Kanpur", District = "Kanpur Nagar", State = "Uttar Pradesh", CountryCode = "IN", Country = "India", Latitude = 26.46523, Longitude = 80.34975, Population = 2823249, FeatureCode = "PPLA2", TimeZoneId = "Asia/Kolkata" },
            new Place { Id = 1267994, Name = "Kānpur", AsciiName = "Kanpur", District = "Kathua", State = "Jammu and Kashmir", CountryCode = "IN", Country = "India", Latitude = 32.4238, Longitude = 75.35573, Population = 0, FeatureCode = "PPL", TimeZoneId = "Asia/Kolkata" },
            new Place { Id = 1264733, Name = "Lucknow", AsciiName = "Lucknow", District = "Lucknow", State = "Uttar Pradesh", CountryCode = "IN", Country = "India", Latitude = 26.83928, Longitude = 80.92313, Population = 2472011, FeatureCode = "PPLA", TimeZoneId = "Asia/Kolkata" },
            new Place { Id = 1174872, Name = "Karachi", AsciiName = "Karachi", State = "Sindh", CountryCode = "PK", Country = "Pakistan", Latitude = 24.8608, Longitude = 67.0104, Population = 11624219, FeatureCode = "PPLA", TimeZoneId = "Asia/Karachi" },
            new Place { Id = 2643743, Name = "London", AsciiName = "London", District = "Greater London", State = "England", CountryCode = "GB", Country = "United Kingdom", Latitude = 51.50853, Longitude = -0.12574, Population = 8961989, FeatureCode = "PPLC", TimeZoneId = "Europe/London" },
            new Place { Id = 4298960, Name = "London", AsciiName = "London", District = "Laurel County", State = "Kentucky", CountryCode = "US", Country = "United States", Latitude = 37.12898, Longitude = -84.08326, Population = 8126, FeatureCode = "PPLA2", TimeZoneId = "America/New_York" });
        await db.SaveChangesAsync();
    }

    public override async ValueTask DisposeAsync()
    {
        await base.DisposeAsync();
        await _sql.DisposeAsync();
        await _azurite.DisposeAsync();
    }

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Testing");
        builder.UseSetting("ConnectionStrings:Default", _sql.GetConnectionString());
        builder.UseSetting("Database:MigrateOnStartup", "true");
        builder.UseSetting("Jwt:SigningKey", "integration-tests-signing-key-0123456789-abcdef");
        builder.UseSetting("Seed:Places:Enabled", "false");
        builder.UseSetting("Seed:Admins:0:Name", "Owner");
        builder.UseSetting("Seed:Admins:0:Email", OwnerEmail);
        builder.UseSetting("Seed:Admins:0:Role", "Owner");
        builder.UseSetting("Seed:Admins:0:Password", OwnerPassword);
        builder.UseSetting("Seed:Admins:1:Name", "Astrologer");
        builder.UseSetting("Seed:Admins:1:Email", AstrologerEmail);
        builder.UseSetting("Seed:Admins:1:Role", "Astrologer");
        builder.UseSetting("Seed:Admins:1:Password", AstrologerPassword);
        builder.UseSetting("RateLimiting:AuthPermitLimit", "10000");
        builder.UseSetting("RateLimiting:AstrologyPermitLimit", "10000");
        builder.UseSetting("RateLimiting:AuthRefreshPermitLimit", "10000");
        builder.UseSetting("RateLimiting:GlobalPermitLimit", "100000");
        builder.UseSetting("Astrology:BuildTransitTablesOnStartup", "false");
        builder.UseSetting("VedAstro:BaseUrl", "http://127.0.0.1:9/api/"); // nothing listens: the readiness check sees an outage
        builder.UseSetting("Horoscopes:AutomationEnabled", "false");
        builder.UseSetting("ContentGeneration:Provider", "offline");
        builder.UseSetting("Storage:ConnectionString", _azurite.GetConnectionString());
        builder.UseSetting("Storage:CreateContainer", "true");
        builder.UseSetting("Payments:KeyId", RazorpayKeyId);
        builder.UseSetting("Payments:KeySecret", RazorpayKeySecret);
        builder.UseSetting("Payments:WebhookSecret", RazorpayWebhookSecret);
        builder.UseSetting("Payments:JobsEnabled", "false");
        builder.UseSetting("RateLimiting:PaymentsPermitLimit", "10000");
        builder.UseSetting("Notifications:RemindersEnabled", "false");

        builder.ConfigureServices(services =>
        {
            services.RemoveAll<IFirebaseTokenVerifier>();
            services.AddSingleton<IFirebaseTokenVerifier, FakeFirebaseVerifier>();
            services.RemoveAll<IFirebaseUserDeleter>();
            services.AddSingleton<IFirebaseUserDeleter>(FirebaseUsers);
            services.RemoveAll<IAstrologyProvider>();
            services.AddSingleton<IAstrologyProvider>(Astrology);
            services.RemoveAll<IRazorpayClient>();
            services.AddSingleton<IRazorpayClient>(Razorpay);
            services.RemoveAll<IPushSender>();
            services.AddSingleton<IPushSender>(Push);
            services.RemoveAll<IEmailSender>();
            services.AddSingleton<IEmailSender>(Email);
        });
    }
}

/// <summary>Records which Firebase users were deleted.</summary>
public sealed class FakeFirebaseUserDeleter : IFirebaseUserDeleter
{
    private readonly System.Collections.Concurrent.ConcurrentBag<string> _deleted = [];

    public IReadOnlyCollection<string> Deleted => _deleted;

    public Task DeleteAsync(string uid, CancellationToken cancellationToken)
    {
        _deleted.Add(uid);
        return Task.CompletedTask;
    }
}

/// <summary>Accepts tokens of the form <c>test:{phone}</c>; anything else is rejected like an invalid Firebase token.</summary>
public sealed class FakeFirebaseVerifier : IFirebaseTokenVerifier
{
    public const string Prefix = "test:";

    public static string TokenFor(string phone) => Prefix + phone;

    public Task<FirebaseIdentity> VerifyAsync(string idToken, CancellationToken cancellationToken)
    {
        if (!idToken.StartsWith(Prefix, StringComparison.Ordinal))
        {
            throw new UnauthorizedException("auth.firebase_token_invalid", "Firebase ID token is invalid.");
        }

        var phone = idToken[Prefix.Length..];
        return Task.FromResult(new FirebaseIdentity("firebase-" + phone.TrimStart('+'), phone));
    }
}
