using JyotishKalash.Application.Common;
using JyotishKalash.Domain.Astrology;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace JyotishKalash.Application.Astrology;

/// <summary>A planet entering a sign.</summary>
/// <param name="Time">Ingress moment (UTC, to the minute).</param>
/// <param name="Sign">Sign entered.</param>
/// <param name="Retrograde">Entered moving backwards (from the next sign).</param>
public sealed record SignIngress(DateTimeOffset Time, ZodiacSign Sign, bool Retrograde);

/// <summary>A planet turning retrograde or direct.</summary>
/// <param name="Time">Station moment (UTC, within an hour).</param>
/// <param name="Retrograde">True: turns retrograde; false: turns direct.</param>
public sealed record PlanetStation(DateTimeOffset Time, bool Retrograde);

/// <summary>Every sign change and station of one planet over a range. The same for every user.</summary>
/// <param name="Planet">Planet.</param>
/// <param name="From">Range start (UTC).</param>
/// <param name="To">Range end (UTC).</param>
/// <param name="StartSign">Sign at <paramref name="From"/>.</param>
/// <param name="StartRetrograde">Retrograde at <paramref name="From"/>.</param>
/// <param name="Ingresses">Sign changes, oldest first.</param>
/// <param name="Stations">Stations, oldest first.</param>
public sealed record TransitTable(
    Planet Planet,
    DateTimeOffset From,
    DateTimeOffset To,
    ZodiacSign StartSign,
    bool StartRetrograde,
    IReadOnlyList<SignIngress> Ingresses,
    IReadOnlyList<PlanetStation> Stations)
{
    /// <summary>Ingresses from a list of sign intervals (oldest first); consecutive intervals in the same sign are one stay.</summary>
    public static (ZodiacSign StartSign, IReadOnlyList<SignIngress> Ingresses) IngressesFrom(
        IEnumerable<(ZodiacSign Sign, DateTimeOffset Start)> intervals)
    {
        ArgumentNullException.ThrowIfNull(intervals);
        var ordered = intervals.OrderBy(i => i.Start).ToList();
        if (ordered.Count == 0)
        {
            throw new ArgumentException("No sign intervals.", nameof(intervals));
        }

        var ingresses = new List<SignIngress>();
        var current = ordered[0].Sign;
        foreach (var (sign, start) in ordered.Skip(1))
        {
            if (sign == current)
            {
                continue;
            }

            var backwards = (int)sign == ((int)current + 11) % 12;
            ingresses.Add(new SignIngress(start, sign, backwards));
            current = sign;
        }

        return (ordered[0].Sign, ingresses);
    }
}

/// <summary>A cached transit table with how it was calculated.</summary>
/// <param name="Table">The table.</param>
/// <param name="Provider">Provider that calculated it.</param>
/// <param name="Ayanamsa">Ayanamsa it was calculated with.</param>
/// <param name="CalculatedAt">When it was calculated (UTC).</param>
public sealed record TransitTableResponse(TransitTable Table, string Provider, string Ayanamsa, DateTimeOffset CalculatedAt);

/// <summary>
/// Planet transit tables (Saturn for Sade Sati / Dhaiya). Built once per provider and ayanamsa by a background job, then
/// served from the database; the apps cache them and do the per-user work themselves.
/// </summary>
public sealed partial class TransitService(
    IAppDbContext db,
    IAstrologyProvider provider,
    TimeProvider timeProvider,
    IOptions<AstrologyOptions> options,
    ILogger<TransitService> logger)
{
    /// <summary>Planets with a table.</summary>
    public static readonly IReadOnlyList<Planet> Planets = [Planet.Saturn];

    private DateTimeOffset From => new(options.Value.TransitTableStart.ToDateTime(TimeOnly.MinValue), TimeSpan.Zero);

    private DateTimeOffset To => new(options.Value.TransitTableEnd.ToDateTime(TimeOnly.MinValue), TimeSpan.Zero);

    /// <summary>The stored table. One built with older settings is still served until the rebuild replaces it.</summary>
    /// <exception cref="AstrologyUnavailableException">Not built yet.</exception>
    public async Task<TransitTableResponse> GetAsync(Planet planet, CancellationToken cancellationToken)
    {
        var row = await db.TransitTables.AsNoTracking()
            .FirstOrDefaultAsync(t => t.Planet == planet && t.Provider == provider.Name, cancellationToken);
        return row is null ? throw new AstrologyUnavailableException() : ToResponse(row);
    }

    /// <summary>Builds and stores the table unless a current one exists. Takes minutes with VedAstro (a few thousand calls).</summary>
    /// <returns>True if it was (re)built.</returns>
    public async Task<bool> EnsureAsync(Planet planet, CancellationToken cancellationToken)
    {
        var row = await db.TransitTables
            .FirstOrDefaultAsync(t => t.Planet == planet && t.Provider == provider.Name, cancellationToken);
        if (row is not null && IsCurrent(row))
        {
            return false;
        }

        LogBuilding(planet, provider.Name);
        var result = await provider.GetTransitTableAsync(planet, From, To, cancellationToken);
        if (row is null)
        {
            row = new TransitTableCache
            {
                Planet = planet,
                Provider = provider.Name,
                Ayanamsa = string.Empty,
                SettingsJson = string.Empty,
                ResultJson = string.Empty,
                RawJson = string.Empty,
            };
            db.TransitTables.Add(row);
        }

        row.Ayanamsa = result.Settings.Ayanamsa;
        row.RangeStart = From;
        row.RangeEnd = To;
        row.CalculatedAt = timeProvider.GetUtcNow();
        row.SettingsJson = AstroJson.Serialize(result.Settings);
        row.ResultJson = AstroJson.Serialize(result.Result);
        row.RawJson = result.RawJson;
        try
        {
            await db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException)
        {
            // Another instance stored it first; theirs is equivalent.
            return false;
        }

        LogBuilt(planet, result.Result.Ingresses.Count, result.Result.Stations.Count);
        return true;
    }

    private bool IsCurrent(TransitTableCache row) =>
        row.Ayanamsa == provider.Settings.Ayanamsa && row.RangeStart == From && row.RangeEnd == To;

    private static TransitTableResponse ToResponse(TransitTableCache row) =>
        new(AstroJson.Deserialize<TransitTable>(row.ResultJson), row.Provider, row.Ayanamsa, row.CalculatedAt);

    [LoggerMessage(Level = LogLevel.Information, Message = "Building the {Planet} transit table with {Provider}")]
    private partial void LogBuilding(Planet planet, string provider);

    [LoggerMessage(Level = LogLevel.Information, Message = "Stored the {Planet} transit table: {Ingresses} ingresses, {Stations} stations")]
    private partial void LogBuilt(Planet planet, int ingresses, int stations);
}
