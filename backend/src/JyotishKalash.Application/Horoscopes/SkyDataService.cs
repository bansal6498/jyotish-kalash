using JyotishKalash.Application.Astrology;
using JyotishKalash.Application.Common;
using JyotishKalash.Domain.Astrology;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace JyotishKalash.Application.Horoscopes;

/// <summary>
/// Daily sky snapshots for the horoscope pipeline: the nine grahas at the reference place and time (default New Delhi,
/// 06:00 IST), Lahiri. Each date is fetched from the provider once and stored in <c>SkySnapshots</c>; a failed date is
/// stored as Missing, logged, and tried again on the next request (the hourly job).
/// </summary>
public sealed partial class SkyDataService(
    IAppDbContext db,
    IAstrologyProvider provider,
    TimeProvider timeProvider,
    IOptions<HoroscopeOptions> options,
    ILogger<SkyDataService> logger)
{
    private HoroscopeOptions Options => options.Value;

    /// <summary>The moment the positions for <paramref name="date"/> are taken (reference time in the reference zone).</summary>
    public DateTimeOffset MomentOf(DateOnly date)
    {
        var zone = TimeZoneInfo.FindSystemTimeZoneById(Options.TimeZoneId);
        var local = date.ToDateTime(Options.SnapshotLocalTime, DateTimeKind.Unspecified);
        return new DateTimeOffset(local, zone.GetUtcOffset(local));
    }

    /// <summary>Snapshot for one date, from the cache or the provider.</summary>
    /// <exception cref="SkyDataMissingException">Not stored and the provider failed.</exception>
    public async Task<SkySnapshot> GetAsync(DateOnly date, CancellationToken cancellationToken)
    {
        var ayanamsa = provider.Settings.Ayanamsa;
        var row = await db.SkySnapshots.FirstOrDefaultAsync(
            s => s.DateLocal == date && s.PlaceKey == Options.PlaceKey && s.Ayanamsa == ayanamsa && s.Provider == provider.Name,
            cancellationToken);
        if (row is { Status: SkySnapshotStatus.Ok })
        {
            return ToSnapshot(row);
        }

        var moment = MomentOf(date);
        if (row is null)
        {
            row = new SkySnapshotCache
            {
                DateLocal = date,
                PlaceKey = Options.PlaceKey,
                Ayanamsa = ayanamsa,
                Provider = provider.Name,
                SettingsJson = string.Empty,
                ResultJson = string.Empty,
                RawJson = string.Empty,
            };
            db.SkySnapshots.Add(row);
        }

        row.Moment = moment.ToUniversalTime();
        row.Attempts++;
        try
        {
            var result = await provider.GetSkyPositionsAsync(moment, Options.ReferenceLatitude, Options.ReferenceLongitude, cancellationToken);
            row.Status = SkySnapshotStatus.Ok;
            row.LastError = null;
            row.SettingsJson = AstroJson.Serialize(result.Settings);
            row.ResultJson = AstroJson.Serialize(result.Result);
            row.RawJson = result.RawJson;
        }
        catch (AstrologyProviderException ex)
        {
            row.Status = SkySnapshotStatus.Missing;
            row.LastError = ex.Message.Length > 400 ? ex.Message[..400] : ex.Message;
            LogMissing(ex, date, row.Attempts);
        }

        try
        {
            await db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException)
        {
            // Another instance stored the same date first; its row wins on the next read.
        }

        return row.Status == SkySnapshotStatus.Ok
            ? ToSnapshot(row)
            : throw new SkyDataMissingException(date, row.LastError ?? "provider failed");
    }

    /// <summary>
    /// Snapshots for every date from <paramref name="from"/> to <paramref name="to"/> (inclusive), fetching the missing
    /// ones one date at a time (the VedAstro client keeps to the per-minute budget).
    /// </summary>
    /// <exception cref="SkyDataMissingException">A date could not be fetched; the dates before it stay stored.</exception>
    public async Task<IReadOnlyList<SkySnapshot>> GetRangeAsync(DateOnly from, DateOnly to, CancellationToken cancellationToken) =>
        await GetDatesAsync(Dates(from, to, 1), cancellationToken);

    /// <summary>Snapshots for the given dates, in order.</summary>
    /// <exception cref="SkyDataMissingException">A date could not be fetched.</exception>
    public async Task<IReadOnlyList<SkySnapshot>> GetDatesAsync(IEnumerable<DateOnly> dates, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(dates);
        var wanted = dates.Distinct().Order().ToList();
        if (wanted.Count == 0)
        {
            return [];
        }

        var ayanamsa = provider.Settings.Ayanamsa;
        var first = wanted[0];
        var last = wanted[^1];
        var stored = await db.SkySnapshots.AsNoTracking()
            .Where(s => s.DateLocal >= first && s.DateLocal <= last && s.PlaceKey == Options.PlaceKey && s.Ayanamsa == ayanamsa
                && s.Provider == provider.Name && s.Status == SkySnapshotStatus.Ok)
            .ToListAsync(cancellationToken);
        var byDate = stored.ToDictionary(s => s.DateLocal);

        var result = new List<SkySnapshot>(wanted.Count);
        foreach (var date in wanted)
        {
            result.Add(byDate.TryGetValue(date, out var row) ? ToSnapshot(row) : await GetAsync(date, cancellationToken));
        }

        return result;
    }

    /// <summary>Dates the provider still has to be asked for (not stored, or Missing) in a range; for planning batches.</summary>
    public async Task<IReadOnlyList<DateOnly>> MissingDatesAsync(DateOnly from, DateOnly to, CancellationToken cancellationToken)
    {
        var ayanamsa = provider.Settings.Ayanamsa;
        var stored = await db.SkySnapshots.AsNoTracking()
            .Where(s => s.DateLocal >= from && s.DateLocal <= to && s.PlaceKey == Options.PlaceKey && s.Ayanamsa == ayanamsa
                && s.Provider == provider.Name && s.Status == SkySnapshotStatus.Ok)
            .Select(s => s.DateLocal)
            .ToListAsync(cancellationToken);
        var have = stored.ToHashSet();
        return Dates(from, to, 1).Where(d => !have.Contains(d)).ToList();
    }

    /// <summary>Today in the reference zone.</summary>
    public DateOnly Today()
    {
        var zone = TimeZoneInfo.FindSystemTimeZoneById(Options.TimeZoneId);
        return DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(timeProvider.GetUtcNow(), zone).DateTime);
    }

    public static IEnumerable<DateOnly> Dates(DateOnly from, DateOnly to, int stepDays)
    {
        for (var d = from; d <= to; d = d.AddDays(stepDays))
        {
            yield return d;
        }
    }

    private static SkySnapshot ToSnapshot(SkySnapshotCache row) =>
        new(row.DateLocal, row.Moment, AstroJson.Deserialize<List<SkyPlanet>>(row.ResultJson).OrderBy(p => p.Planet).ToList());

    [LoggerMessage(Level = LogLevel.Error, Message = "Sky data for {Date} is missing after provider retries (attempt {Attempts}); the horoscope job will try again")]
    private partial void LogMissing(Exception exception, DateOnly date, int attempts);
}
