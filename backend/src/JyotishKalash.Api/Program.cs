using System.Text.Json;
using System.Text.Json.Serialization;
using JyotishKalash.Api.Auth;
using JyotishKalash.Api.Cli;
using JyotishKalash.Api.Http;
using JyotishKalash.Api.OpenApi;
using JyotishKalash.Application;
using JyotishKalash.Infrastructure;
using JyotishKalash.Infrastructure.Auth;
using JyotishKalash.Infrastructure.Seeding;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.Extensions.Options;
using Serilog;

var builder = WebApplication.CreateBuilder(args);
var isCommand = args is [HoroscopeCommands.Name, ..];
if (isCommand)
{
    // Commands print their own output; keep the log to warnings so it stays readable.
    builder.Configuration.AddInMemoryCollection(new Dictionary<string, string?>
    {
        ["Serilog:MinimumLevel:Default"] = "Warning",
        ["Serilog:MinimumLevel:Override:Microsoft.AspNetCore"] = "Warning",
        ["Serilog:MinimumLevel:Override:Microsoft.EntityFrameworkCore"] = "Warning",
    });
}

// Logging: Serilog, configured from the "Serilog" section (console / App Service log stream).
// Requests, dependencies, exceptions and metrics go to Application Insights (Http/Telemetry.cs).
builder.Services.AddSerilog((services, logger) => logger
    .ReadFrom.Configuration(builder.Configuration)
    .ReadFrom.Services(services)
    .Enrich.FromLogContext()
    .Enrich.With<JyotishKalash.Api.Http.RequestPathRedactionEnricher>());

builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddTelemetry(builder.Configuration);
builder.Services.AddApplication(builder.Configuration);
builder.Services.AddInfrastructure(builder.Configuration);

builder.Services
    .AddControllers(options => options.Filters.Add<ValidationFilter>())
    .AddJsonOptions(options =>
    {
        // Malformed JSON gets a generic message instead of .NET type names.
        options.AllowInputFormatterExceptionMessages = false;
        options.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter(JsonNamingPolicy.CamelCase, allowIntegerValues: false));
        options.JsonSerializerOptions.DefaultIgnoreCondition = JsonIgnoreCondition.Never;
    });
// Model-binding failures (e.g. malformed JSON) use the same problem format as FluentValidation errors.
builder.Services.Configure<Microsoft.AspNetCore.Mvc.ApiBehaviorOptions>(options => options.InvalidModelStateResponseFactory = context =>
{
    var factory = context.HttpContext.RequestServices.GetRequiredService<Microsoft.AspNetCore.Mvc.Infrastructure.ProblemDetailsFactory>();
    var problem = factory.CreateValidationProblemDetails(context.HttpContext, context.ModelState, StatusCodes.Status400BadRequest);
    problem.Extensions["code"] = "validation_failed";
    return ProblemResults.Json(problem);
});
builder.Services.Configure<Microsoft.AspNetCore.Http.Json.JsonOptions>(options =>
    options.SerializerOptions.Converters.Add(new JsonStringEnumConverter(JsonNamingPolicy.CamelCase, allowIntegerValues: false)));

builder.Services.AddProblemDetails(options => options.CustomizeProblemDetails = context =>
{
    if (context.HttpContext.Items.TryGetValue(CorrelationIdMiddleware.ItemKey, out var correlationId))
    {
        context.ProblemDetails.Extensions["correlationId"] = correlationId;
    }
});
builder.Services.AddExceptionHandler<ExceptionHandler>();

builder.Services.AddOpenApi(options =>
{
    options.AddDocumentTransformer<BearerSecurityTransformer>();
    options.AddOperationTransformer<BearerSecurityTransformer>();
    options.AddSchemaTransformer<ExamplesTransformer>();
    options.AddOperationTransformer<ProblemExamplesTransformer>();
    options.AddDocumentTransformer((document, _, _) =>
    {
        document.Info.Title = "Jyotish Kalash API";
        document.Info.Version = "v1";
        return Task.CompletedTask;
    });
});

// Our own JWTs (HS256). Inbound claim mapping is off so "sub" and "role" keep their names.
builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme).AddJwtBearer();
builder.Services.AddOptions<JwtBearerOptions>(JwtBearerDefaults.AuthenticationScheme)
    .Configure<IOptions<JwtOptions>>((options, jwt) =>
    {
        options.MapInboundClaims = false;
        options.TokenValidationParameters = new()
        {
            ValidIssuer = jwt.Value.Issuer,
            ValidAudience = jwt.Value.Audience,
            IssuerSigningKey = JwtAccessTokenIssuer.CreateKey(jwt.Value.SigningKey),
            ValidAlgorithms = ["HS256"],
            NameClaimType = AuthClaims.Subject,
            RoleClaimType = AuthClaims.Role,
            ClockSkew = TimeSpan.FromSeconds(30),
        };
    });
builder.Services.AddAuthorization(AuthPolicies.Configure);

builder.Services.AddApiRateLimiting(builder.Configuration);

var adminOrigins = builder.Configuration.GetSection("Cors:AdminOrigins").Get<string[]>() ?? [];
builder.Services.AddCors(options => options.AddDefaultPolicy(policy => policy
    .WithOrigins(adminOrigins)
    .WithHeaders("Authorization", "Content-Type", CorrelationIdMiddleware.HeaderName)
    .WithExposedHeaders(CorrelationIdMiddleware.HeaderName)
    .WithMethods("GET", "POST", "PUT", "DELETE")));

// Azure App Service terminates TLS and forwards the client IP (used for rate limiting).
builder.Services.Configure<ForwardedHeadersOptions>(options =>
{
    options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
    options.KnownIPNetworks.Clear();
    options.KnownProxies.Clear();
});

builder.Services.AddHsts(options =>
{
    options.MaxAge = TimeSpan.FromDays(365);
    options.IncludeSubDomains = false; // azurewebsites.net / custom domains are set per host
});

// JSON compresses well (Kundli and product lists shrink ~5-10x), which matters on slow mobile networks.
builder.Services.AddResponseCompression(options =>
{
    options.EnableForHttps = true;
    options.Providers.Add<Microsoft.AspNetCore.ResponseCompression.BrotliCompressionProvider>();
    options.Providers.Add<Microsoft.AspNetCore.ResponseCompression.GzipCompressionProvider>();
});
builder.Services.Configure<Microsoft.AspNetCore.ResponseCompression.BrotliCompressionProviderOptions>(o => o.Level = System.IO.Compression.CompressionLevel.Fastest);
builder.Services.Configure<Microsoft.AspNetCore.ResponseCompression.GzipCompressionProviderOptions>(o => o.Level = System.IO.Compression.CompressionLevel.Fastest);

var app = builder.Build();

// "horoscopes ..." runs a one-off command (backfill, dry-run, sky cache) instead of the web server.
if (isCommand)
{
    await app.Services.InitializeDatabaseAsync();
    return await HoroscopeCommands.RunAsync(app.Services, args[1..], Console.Out, CancellationToken.None);
}

app.UseForwardedHeaders();
app.UseResponseCompression();
app.UseMiddleware<SecurityHeadersMiddleware>();
app.UseMiddleware<CorrelationIdMiddleware>();
app.UseSerilogRequestLogging(options =>
{
    options.MessageTemplate = "HTTP {RequestMethod} {SafePath} responded {StatusCode} in {Elapsed:0.0000} ms";
    options.EnrichDiagnosticContext = (diagnostics, http) => diagnostics.Set("SafePath", LogPaths.Redact(http.Request.Path));
});
app.UseExceptionHandler();
app.UseStatusCodePages();

if (app.Environment.IsDevelopment() || app.Environment.IsStaging())
{
    app.MapOpenApi().AllowAnonymous();
    app.UseSwaggerUI(options =>
    {
        options.SwaggerEndpoint("/openapi/v1.json", "Jyotish Kalash API v1");
        options.DocumentTitle = "Jyotish Kalash API";
    });
}

if (!app.Environment.IsDevelopment())
{
    app.UseHsts();
    app.UseHttpsRedirection();
}

app.UseCors();
app.UseAuthentication();
app.UseAuthorization();
app.UseMiddleware<ActiveAccountMiddleware>();
app.UseRateLimiter();

app.MapControllers();

await app.Services.InitializeDatabaseAsync();
await app.RunAsync();
return 0;
