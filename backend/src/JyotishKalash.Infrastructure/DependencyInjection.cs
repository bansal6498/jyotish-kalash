using JyotishKalash.Application.Astrology;
using JyotishKalash.Application.Auth;
using JyotishKalash.Application.Common;
using JyotishKalash.Application.Consultations;
using JyotishKalash.Application.Uploads;
using JyotishKalash.Infrastructure.Astrology;
using JyotishKalash.Infrastructure.Auth;
using JyotishKalash.Infrastructure.Consultations;
using JyotishKalash.Infrastructure.Persistence;
using JyotishKalash.Infrastructure.Seeding;
using JyotishKalash.Infrastructure.Storage;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Http.Resilience;
using Microsoft.Extensions.Options;
using Polly;

namespace JyotishKalash.Infrastructure;

public static class DependencyInjection
{
    public static IServiceCollection AddInfrastructure(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddOptions<JwtOptions>()
            .Bind(configuration.GetSection(JwtOptions.SectionName))
            .ValidateDataAnnotations()
            .ValidateOnStart();
        services.AddOptions<FirebaseOptions>().Bind(configuration.GetSection(FirebaseOptions.SectionName));
        services.AddOptions<SeedOptions>().Bind(configuration.GetSection(SeedOptions.SectionName));
        services.AddOptions<DatabaseOptions>().Bind(configuration.GetSection(DatabaseOptions.SectionName));
        services.AddOptions<StorageOptions>().Bind(configuration.GetSection(StorageOptions.SectionName));

        services.AddSingleton<AuditableInterceptor>();
        services.AddDbContext<AppDbContext>((sp, options) =>
        {
            var connectionString = configuration.GetConnectionString("Default")
                ?? throw new InvalidOperationException("ConnectionStrings:Default is not configured.");
            options.UseSqlServer(connectionString, sql => sql.EnableRetryOnFailure())
                .AddInterceptors(sp.GetRequiredService<AuditableInterceptor>());
        });
        services.AddScoped<IAppDbContext>(sp => sp.GetRequiredService<AppDbContext>());

        services.AddSingleton<IAccessTokenIssuer, JwtAccessTokenIssuer>();
        services.AddSingleton<IAdminPasswordHasher, AdminPasswordHasher>();
        services.AddSingleton<IFirebaseTokenVerifier, FirebaseTokenVerifier>();
        services.AddSingleton<IFileStorage, BlobFileStorage>();
        services.AddSingleton<IImageProcessor, SkiaImageProcessor>();

        services.AddScoped<IScheduleLock, SqlScheduleLock>();
        services.AddHostedService<HoldExpiryService>();
        services.AddHostedService<TransitTableWarmup>();

        services.AddVedAstro(configuration);

        services.AddScoped<DatabaseSeeder>();
        services.AddScoped<PlaceSeeder>();
        return services;
    }

    private static void AddVedAstro(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddOptions<VedAstroOptions>()
            .Bind(configuration.GetSection(VedAstroOptions.SectionName))
            .ValidateDataAnnotations()
            .ValidateOnStart();
        services.AddOptions<AstrologyOptions>()
            .Validate(o => o.NodeType == "Mean", "Astrology:NodeType must be Mean: VedAstro only calculates the mean Rahu/Ketu node.")
            .Validate(o => o.DasaYearConvention is "MeanTropical" or "TrueSiderealSolar" or "Fixed360Days", "Astrology:DasaYearConvention must be MeanTropical, TrueSiderealSolar or Fixed360Days.")
            .Validate(o => !string.IsNullOrWhiteSpace(o.Ayanamsa), "Astrology:Ayanamsa is required.")
            .ValidateOnStart();

        services.AddHttpClient<VedAstroClient>((sp, http) =>
            {
                var options = sp.GetRequiredService<IOptions<VedAstroOptions>>().Value;
                http.BaseAddress = new Uri(options.BaseUrl.EndsWith('/') ? options.BaseUrl : options.BaseUrl + "/");
                http.Timeout = Timeout.InfiniteTimeSpan; // the resilience pipeline owns timeouts
                if (!string.IsNullOrEmpty(options.ApiKey))
                {
                    http.DefaultRequestHeaders.Add("x-api-key", options.ApiKey);
                }
            })
            .AddResilienceHandler("vedastro", (pipeline, context) =>
            {
                var options = context.ServiceProvider.GetRequiredService<IOptions<VedAstroOptions>>().Value;
                var attempt = TimeSpan.FromSeconds(options.TimeoutSeconds);
                pipeline
                    .AddTimeout(attempt * (options.MaxRetries + 1) + TimeSpan.FromSeconds(5))
                    .AddRetry(new HttpRetryStrategyOptions
                    {
                        MaxRetryAttempts = options.MaxRetries,
                        BackoffType = DelayBackoffType.Exponential,
                        UseJitter = true,
                        Delay = TimeSpan.FromMilliseconds(500),
                    })
                    .AddCircuitBreaker(new HttpCircuitBreakerStrategyOptions
                    {
                        // Opens when half of at least 10 calls in 60 s fail; probes again after 30 s.
                        FailureRatio = 0.5,
                        MinimumThroughput = 10,
                        SamplingDuration = TimeSpan.FromSeconds(60),
                        BreakDuration = TimeSpan.FromSeconds(30),
                    })
                    .AddTimeout(attempt);
            });
        services.AddScoped<IAstrologyProvider, VedAstroProvider>();
    }
}
