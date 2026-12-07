using FluentValidation;
using JyotishKalash.Application.Common;
using JyotishKalash.Domain.Astrology;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace JyotishKalash.Application.Astrology;

/// <summary>Panchang query.</summary>
/// <param name="Date">Local date (YYYY-MM-DD); default today in the place's zone.</param>
/// <param name="Lat">Latitude, −90..90.</param>
/// <param name="Long">Longitude, −180..180.</param>
/// <param name="Tz">IANA zone id; default Asia/Kolkata.</param>
public sealed record PanchangQuery
{
    /// <example>2026-12-02</example>
    public DateOnly? Date { get; init; }

    /// <example>26.46523</example>
    public double Lat { get; init; }

    /// <example>80.34975</example>
    [System.Diagnostics.CodeAnalysis.SuppressMessage("Naming", "CA1720", Justification = "Query parameter name ?long= is part of the API contract.")]
    public double Long { get; init; }

    /// <example>Asia/Kolkata</example>
    public string? Tz { get; init; }
}

public sealed class PanchangQueryValidator : AbstractValidator<PanchangQuery>
{
    public PanchangQueryValidator()
    {
        RuleFor(x => x.Lat).InclusiveBetween(-66, 66).WithMessage("Latitude must be between −66 and 66 (no sunrise/sunset beyond the polar circles).");
        RuleFor(x => x.Long).InclusiveBetween(-180, 180);
        RuleFor(x => x.Tz).MaximumLength(64).Must(tz => tz is null || TimeZones.IsIanaId(tz))
            .WithMessage("Time zone must be an IANA id such as Asia/Kolkata.");
        RuleFor(x => x.Date).InclusiveBetween(new DateOnly(1900, 1, 1), new DateOnly(2100, 12, 31));
    }
}

/// <summary>Panchang with cache metadata.</summary>
/// <param name="Panchang">The Panchang.</param>
/// <param name="Provider">Provider used.</param>
/// <param name="Settings">Settings used.</param>
public sealed record PanchangResponse(PanchangResult Panchang, string Provider, AstrologySettings Settings);

/// <summary>Panchang per place and local date: one provider calculation per place per day, then cached.</summary>
public sealed partial class PanchangService(
    IAppDbContext db,
    IAstrologyProvider provider,
    TimeProvider timeProvider,
    IOptions<AstrologyOptions> options,
    ILogger<PanchangService> logger)
{
    public async Task<PanchangResponse> GetAsync(PanchangQuery query, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(query);

        var place = new PlaceInput(query.Lat, query.Long, query.Tz ?? options.Value.HomeTimeZoneId);
        var zone = TimeZoneInfo.FindSystemTimeZoneById(place.TimeZoneId);
        var date = query.Date ?? DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(timeProvider.GetUtcNow(), zone).DateTime);

        var cached = await db.PanchangCache.AsNoTracking()
            .FirstOrDefaultAsync(p => p.DateLocal == date && p.PlaceKey == place.Key && p.Provider == provider.Name, cancellationToken);
        var settingsJson = AstroJson.Serialize(provider.Settings);
        // Rows cached before Choghadiya was added are recalculated (and kept as a fallback if the provider is down).
        if (cached is not null && cached.SettingsJson == settingsJson && HasChoghadiya(cached))
        {
            return ToResponse(cached);
        }

        ProviderResult<PanchangResult> result;
        try
        {
            result = await provider.GetPanchangAsync(date, place, cancellationToken);
        }
        catch (AstrologyProviderException ex)
        {
            LogProviderFailed(ex, provider.Name);
            return cached is not null ? ToResponse(cached) : throw new AstrologyUnavailableException();
        }

        var row = await db.PanchangCache.FirstOrDefaultAsync(p => p.DateLocal == date && p.PlaceKey == place.Key && p.Provider == provider.Name, cancellationToken);
        if (row is null)
        {
            row = new PanchangCache
            {
                DateLocal = date,
                PlaceKey = place.Key,
                Provider = provider.Name,
                SettingsJson = string.Empty,
                ResultJson = string.Empty,
                RawJson = string.Empty,
            };
            db.PanchangCache.Add(row);
        }

        row.SettingsJson = AstroJson.Serialize(result.Settings);
        row.ResultJson = AstroJson.Serialize(result.Result);
        row.RawJson = result.RawJson;
        try
        {
            await db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException)
        {
            // Another request cached the same place/day first; ours is equivalent.
        }

        return new PanchangResponse(result.Result, provider.Name, result.Settings);
    }

    private static bool HasChoghadiya(PanchangCache row) =>
        AstroJson.Deserialize<PanchangResult>(row.ResultJson).Choghadiya is { Count: 16 };

    private static PanchangResponse ToResponse(PanchangCache row) =>
        new(AstroJson.Deserialize<PanchangResult>(row.ResultJson), row.Provider, AstroJson.Deserialize<AstrologySettings>(row.SettingsJson));

    [LoggerMessage(Level = LogLevel.Warning, Message = "Astrology provider {Provider} failed to calculate a Panchang")]
    private partial void LogProviderFailed(Exception exception, string provider);
}
