using JyotishKalash.Application.Astrology;
using JyotishKalash.Application.Auth;
using JyotishKalash.Application.Common;
using JyotishKalash.Application.Consultations;
using JyotishKalash.Application.Horoscopes;
using JyotishKalash.Application.Notifications;
using JyotishKalash.Application.Payments;
using JyotishKalash.Application.Uploads;
using JyotishKalash.Infrastructure.Astrology;
using JyotishKalash.Infrastructure.Auth;
using JyotishKalash.Infrastructure.Consultations;
using JyotishKalash.Infrastructure.ContentGeneration;
using JyotishKalash.Infrastructure.Notifications;
using JyotishKalash.Infrastructure.Payments;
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
        services.AddSingleton<IFirebaseUserDeleter, FirebaseUserDeleter>();
        services.AddSingleton<IFileStorage, BlobFileStorage>();
        services.AddSingleton<IImageProcessor, SkiaImageProcessor>();

        services.AddOptions<SmtpOptions>()
            .Bind(configuration.GetSection(SmtpOptions.SectionName))
            .Validate(o => o.Port is > 0 and <= 65535, "Smtp:Port must be 1–65535.")
            .Validate(o => o.Security is "StartTls" or "SslOnConnect" or "None", "Smtp:Security must be StartTls, SslOnConnect or None.")
            .Validate(o => o.Host.Length == 0 || o.FromAddress.Length > 0, "Smtp:FromAddress is required when Smtp:Host is set.")
            .ValidateOnStart();
        services.AddSingleton<IPushSender, FcmPushSender>();
        services.AddSingleton<IEmailSender, SmtpEmailSender>();
        services.AddHostedService<ReminderJob>();

        services.AddScoped<IScheduleLock, SqlScheduleLock>();
        services.AddHostedService<HoldExpiryService>();
        services.AddHostedService<Shop.ShopOrderExpiryService>();
        services.AddHostedService<Poojas.PoojaExpiryService>();
        services.AddHostedService<TransitTableWarmup>();
        services.AddHostedService<Horoscopes.HoroscopeGenerationJob>();

        services.AddVedAstro(configuration);
        Health.HealthCheckRegistration.AddApiHealthChecks(services);
        services.AddRazorpay();
        services.AddContentGeneration(configuration);

        services.AddScoped<DatabaseSeeder>();
        services.AddScoped<PlaceSeeder>();
        return services;
    }

    /// <summary>The text generator named by <c>ContentGeneration:Provider</c>; swapping it needs no code change.</summary>
    private static void AddContentGeneration(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddOptions<ContentGenerationOptions>()
            .Bind(configuration.GetSection(ContentGenerationOptions.SectionName))
            .ValidateDataAnnotations()
            .Validate(o => o.Provider is "none" or OfflineTextGenerator.ProviderName or ChatCompletionsTextGenerator.ProviderName, "ContentGeneration:Provider must be none, offline or chat-completions.")
            .Validate(o => o.ResponseFormat is "json_schema" or "json_object" or "none", "ContentGeneration:ResponseFormat must be json_schema, json_object or none.")
            .Validate(o => o.Provider != ChatCompletionsTextGenerator.ProviderName || (Uri.TryCreate(o.BaseUrl, UriKind.Absolute, out _) && o.Model.Length > 0 && o.ApiKey.Length > 0), "ContentGeneration needs BaseUrl, Model and ApiKey for chat-completions.")
            .ValidateOnStart();

        services.AddHttpClient<ChatCompletionsTextGenerator>((sp, http) =>
            {
                var options = sp.GetRequiredService<IOptions<ContentGenerationOptions>>().Value;
                if (Uri.TryCreate(options.BaseUrl.EndsWith('/') ? options.BaseUrl : options.BaseUrl + "/", UriKind.Absolute, out var baseUri))
                {
                    http.BaseAddress = baseUri;
                }

                http.Timeout = Timeout.InfiniteTimeSpan; // the resilience pipeline owns timeouts
                if (options.ApiKey.Length > 0)
                {
                    var value = string.IsNullOrEmpty(options.AuthScheme) ? options.ApiKey : $"{options.AuthScheme} {options.ApiKey}";
                    http.DefaultRequestHeaders.TryAddWithoutValidation(options.AuthHeader, value);
                }
            })
            .AddResilienceHandler("content-generation", (pipeline, context) =>
            {
                var options = context.ServiceProvider.GetRequiredService<IOptions<ContentGenerationOptions>>().Value;
                var attempt = TimeSpan.FromSeconds(options.TimeoutSeconds);
                pipeline
                    .AddTimeout((attempt * (options.MaxRetries + 1)) + TimeSpan.FromSeconds(60))
                    .AddRetry(new HttpRetryStrategyOptions
                    {
                        MaxRetryAttempts = options.MaxRetries,
                        BackoffType = DelayBackoffType.Exponential,
                        UseJitter = true,
                        Delay = TimeSpan.FromSeconds(2),
                    })
                    .AddTimeout(attempt);
            });

        services.AddScoped<ITextGenerator>(sp => sp.GetRequiredService<IOptions<ContentGenerationOptions>>().Value.Provider switch
        {
            ChatCompletionsTextGenerator.ProviderName => sp.GetRequiredService<ChatCompletionsTextGenerator>(),
            OfflineTextGenerator.ProviderName => new OfflineTextGenerator(),
            _ => new UnconfiguredTextGenerator(),
        });
    }

    private static void AddRazorpay(this IServiceCollection services)
    {
        services.AddScoped<IInvoiceNumbers, SqlInvoiceNumbers>();
        services.AddHostedService<PaymentReconciliationService>();
        services.AddHttpClient<IRazorpayClient, RazorpayClient>((sp, http) =>
            {
                var options = sp.GetRequiredService<IOptions<PaymentOptions>>().Value;
                http.BaseAddress = new Uri(options.BaseUrl.EndsWith('/') ? options.BaseUrl : options.BaseUrl + "/");
                http.Timeout = TimeSpan.FromSeconds(options.TimeoutSeconds);
            });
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

        services.AddSingleton<VedAstroRateLimit>();
        services.AddTransient<VedAstroRateLimitHandler>();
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
            // Outermost: wait for the request budget before the retry/timeout pipeline starts.
            .AddHttpMessageHandler<VedAstroRateLimitHandler>()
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
