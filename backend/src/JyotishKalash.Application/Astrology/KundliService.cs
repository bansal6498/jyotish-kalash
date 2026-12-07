using FluentValidation;
using JyotishKalash.Application.Common;
using JyotishKalash.Application.Users;
using JyotishKalash.Domain.Astrology;
using JyotishKalash.Domain.Common;
using JyotishKalash.Domain.Users;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace JyotishKalash.Application.Astrology;

/// <summary>A Kundli with where it came from.</summary>
/// <param name="BirthProfileId">Birth profile, or null for a preview.</param>
/// <param name="Name">Person's name.</param>
/// <param name="Birth">Birth details used.</param>
/// <param name="Chart">The chart.</param>
/// <param name="Provider">Provider that calculated it.</param>
/// <param name="Settings">Settings used.</param>
/// <param name="CalculatedAt">When it was calculated.</param>
/// <param name="IsStale">True when the birth details or settings changed but the provider was down, so an older chart is shown.</param>
public sealed record KundliResponse(
    Guid? BirthProfileId,
    string Name,
    BirthInput Birth,
    ChartResult Chart,
    string Provider,
    AstrologySettings Settings,
    DateTimeOffset CalculatedAt,
    bool IsStale);

/// <summary>Birth details of a person who is not saved.</summary>
/// <param name="Name">Name, 1–100 characters.</param>
/// <param name="Gender"><c>male</c>, <c>female</c> or <c>other</c>.</param>
/// <param name="BirthDate">Local birth date.</param>
/// <param name="BirthTime">Local birth time; required unless timeUnknown.</param>
/// <param name="TimeUnknown">Birth time not known.</param>
/// <param name="PlaceName">Birth place label.</param>
/// <param name="Latitude">−90..90.</param>
/// <param name="Longitude">−180..180.</param>
/// <param name="TimeZoneId">IANA zone id.</param>
public sealed record BirthDetailsRequest(
    string Name,
    Gender Gender,
    DateOnly BirthDate,
    TimeOnly? BirthTime,
    bool TimeUnknown,
    string PlaceName,
    double Latitude,
    double Longitude,
    string TimeZoneId)
{
    public BirthInput ToInput() =>
        new(Name.Trim(), Gender, BirthDate, TimeUnknown ? null : BirthTime, PlaceName.Trim(), Latitude, Longitude, TimeZoneId);
}

public sealed class BirthDetailsRequestValidator : AbstractValidator<BirthDetailsRequest>
{
    public BirthDetailsRequestValidator(TimeProvider timeProvider)
    {
        RuleFor(x => x.Name).NotEmpty().MaximumLength(100);
        RuleFor(x => x.Gender).IsInEnum();
        RuleFor(x => x.BirthDate)
            .GreaterThanOrEqualTo(new DateOnly(1900, 1, 1))
            .LessThanOrEqualTo(_ => DateOnly.FromDateTime(timeProvider.GetUtcNow().UtcDateTime).AddDays(1))
            .WithMessage("Birth date cannot be in the future.");
        RuleFor(x => x.BirthTime).NotNull().When(x => !x.TimeUnknown)
            .WithMessage("Birth time is required unless timeUnknown is true.");
        RuleFor(x => x.PlaceName).NotEmpty().MaximumLength(200);
        RuleFor(x => x.Latitude).InclusiveBetween(-90, 90);
        RuleFor(x => x.Longitude).InclusiveBetween(-180, 180);
        RuleFor(x => x.TimeZoneId).NotEmpty().MaximumLength(64)
            .Must(TimeZones.IsIanaId).WithMessage("Time zone must be an IANA id such as Asia/Kolkata.");
    }
}

/// <summary>Kundli for saved birth profiles (cached in <see cref="Chart"/>) and for unsaved people (not stored).</summary>
public sealed partial class KundliService(
    IAppDbContext db,
    IAstrologyProvider provider,
    TimeProvider timeProvider,
    ILogger<KundliService> logger)
{
    public async Task<KundliResponse> GetForUserAsync(Guid userId, Guid birthProfileId, CancellationToken cancellationToken)
    {
        await CurrentUser.GetActiveAsync(db, userId, cancellationToken);
        return await GetAsync(userId, birthProfileId, cancellationToken);
    }

    /// <summary>For admins: any user's profile.</summary>
    public Task<KundliResponse> GetForAdminAsync(Guid userId, Guid birthProfileId, CancellationToken cancellationToken) =>
        GetAsync(userId, birthProfileId, cancellationToken);

    /// <summary>Chart for someone not saved. Open to guests (no account), so it is never stored.</summary>
    public async Task<KundliResponse> PreviewAsync(BirthDetailsRequest request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);

        var input = request.ToInput();
        var result = await CalculateAsync(input, cancellationToken) ?? throw new AstrologyUnavailableException();
        return new KundliResponse(null, input.Name, input, result.Result, provider.Name, result.Settings, timeProvider.GetUtcNow(), false);
    }

    /// <summary>Cached chart for a profile, or a fresh calculation (saved) when there is none or it is stale.</summary>
    internal async Task<(Chart Chart, bool IsStale)?> GetOrCalculateChartAsync(BirthProfile profile, CancellationToken cancellationToken)
    {
        var input = ToInput(profile);
        var hash = InputHash(input);
        var chart = await db.Charts.FirstOrDefaultAsync(c => c.BirthProfileId == profile.Id, cancellationToken);
        if (chart is not null && chart.InputHash == hash)
        {
            return (chart, false);
        }

        var result = await CalculateAsync(input, cancellationToken);
        if (result is null)
        {
            return chart is null ? null : (chart, true);
        }

        if (chart is null)
        {
            chart = new Chart
            {
                BirthProfileId = profile.Id,
                Provider = provider.Name,
                InputHash = hash,
                SettingsJson = string.Empty,
                ResultJson = string.Empty,
                RawJson = string.Empty,
            };
            db.Charts.Add(chart);
        }

        chart.Provider = provider.Name;
        chart.InputHash = hash;
        chart.SettingsJson = AstroJson.Serialize(result.Settings);
        chart.ResultJson = AstroJson.Serialize(result.Result);
        chart.RawJson = result.RawJson;

        try
        {
            await db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException)
        {
            // Two first views at once: the other request saved it. Serve what we calculated.
            db.Charts.Entry(chart).State = EntityState.Detached;
        }

        return (chart, false);
    }

    public static BirthInput ToInput(BirthProfile p) =>
        new(p.Name, p.Gender, p.BirthDateLocal, p.TimeUnknown ? null : p.BirthTimeLocal, p.PlaceName, p.Latitude, p.Longitude, p.TimeZoneId);

    private async Task<KundliResponse> GetAsync(Guid userId, Guid birthProfileId, CancellationToken cancellationToken)
    {
        var profile = await db.BirthProfiles.FirstOrDefaultAsync(p => p.Id == birthProfileId && p.UserId == userId, cancellationToken)
            ?? throw new NotFoundException("Birth profile");

        var found = await GetOrCalculateChartAsync(profile, cancellationToken) ?? throw new AstrologyUnavailableException();
        var chart = found.Chart;
        return new KundliResponse(
            profile.Id,
            profile.Name,
            ToInput(profile),
            AstroJson.Deserialize<ChartResult>(chart.ResultJson),
            chart.Provider,
            AstroJson.Deserialize<AstrologySettings>(chart.SettingsJson),
            chart.UpdatedAt == default ? timeProvider.GetUtcNow() : chart.UpdatedAt,
            found.IsStale);
    }

    private string InputHash(BirthInput input) =>
        AstroJson.Hash(
            new { input.BirthDate, input.BirthTime, input.Latitude, input.Longitude, input.TimeZoneId },
            provider.Name,
            provider.Settings);

    private async Task<ProviderResult<ChartResult>?> CalculateAsync(BirthInput input, CancellationToken cancellationToken)
    {
        try
        {
            return await provider.GetChartAsync(input, cancellationToken);
        }
        catch (AstrologyProviderException ex)
        {
            LogProviderFailed(ex, provider.Name);
            return null;
        }
    }

    [LoggerMessage(Level = LogLevel.Warning, Message = "Astrology provider {Provider} failed to calculate a chart")]
    private partial void LogProviderFailed(Exception exception, string provider);
}
