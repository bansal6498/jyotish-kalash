using JyotishKalash.Application.Common;
using JyotishKalash.Infrastructure.Astrology;
using JyotishKalash.Infrastructure.Seeding;

namespace JyotishKalash.UnitTests.Places;

public sealed class WorldPlacesTests
{
    private readonly CancellationToken _ct = TestContext.Current.CancellationToken;

    [Theory]
    [InlineData("Asia/Kolkata", true)]
    [InlineData("America/New_York", true)]
    [InlineData("Europe/Kyiv", true)]
    [InlineData("Asia/Kathmandu", true)]
    [InlineData("UTC", true)]
    [InlineData("India Standard Time", false)]
    [InlineData("Mars/Olympus", false)]
    [InlineData("", false)]
    public void IsIanaId(string id, bool expected) => Assert.Equal(expected, TimeZones.IsIanaId(id));

    [Theory]
    // No DST: India and Nepal's +05:45.
    [InlineData("Asia/Kolkata", "1990-06-15", "10:30", "+05:30")]
    [InlineData("Asia/Kathmandu", "2001-03-01", "08:00", "+05:45")]
    // Ordinary summer and winter times.
    [InlineData("America/New_York", "1985-07-04", "12:00", "-04:00")]
    [InlineData("America/New_York", "1985-01-04", "12:00", "-05:00")]
    // UK double summer time in the war.
    [InlineData("Europe/London", "1943-06-01", "12:00", "+02:00")]
    // Skipped hour (2:30 on 2021-03-14 never happened in New York): read on standard time.
    [InlineData("America/New_York", "2021-03-14", "02:30", "-05:00")]
    // Repeated hour (1:30 on 2021-11-07 happened twice): the first, daylight-time pass.
    [InlineData("America/New_York", "2021-11-07", "01:30", "-04:00")]
    public void LocalTime_UsesOffsetInForce(string zoneId, string date, string time, string offset)
    {
        var zone = TimeZoneInfo.FindSystemTimeZoneById(zoneId);

        var local = VedAstroProvider.LocalTime(zone, DateOnly.Parse(date, System.Globalization.CultureInfo.InvariantCulture), TimeOnly.Parse(time, System.Globalization.CultureInfo.InvariantCulture));

        Assert.Equal(offset, local.ToString("zzz", System.Globalization.CultureInfo.InvariantCulture));
        Assert.Equal(time, local.ToString("HH:mm", System.Globalization.CultureInfo.InvariantCulture));
    }

    [Theory]
    [InlineData("places-in.tsv.gz")]
    [InlineData("places-world.tsv.gz")]
    public async Task SeedFile_RowsAreValid(string file)
    {
        var zones = new HashSet<string>(StringComparer.Ordinal);
        var ids = new HashSet<int>();
        var rows = 0;
        await foreach (var row in PlaceSeeder.ReadRowsAsync(Path.Combine(DataDirectory(), file), _ct))
        {
            rows++;
            Assert.True(ids.Add(row.Id), $"duplicate id {row.Id}");
            Assert.InRange(row.Latitude, -90, 90);
            Assert.InRange(row.Longitude, -180, 180);
            Assert.False(string.IsNullOrEmpty(row.AsciiName), $"no name for {row.Id}");
            Assert.Equal(2, row.CountryCode.Length);
            Assert.InRange(row.Country.Length, 1, 100);
            Assert.InRange(row.AsciiName.Length, 1, 200);
            zones.Add(row.TimeZoneId);
        }

        Assert.True(rows > 100_000);
        // Every zone must pass the birth-profile and kundli validators.
        Assert.DoesNotContain(zones, z => !TimeZones.IsIanaId(z));
    }

    [Fact]
    public async Task SeedFiles_IndiaIsIndia_WorldIsNot()
    {
        var india = await PlaceSeeder.ReadRowsAsync(Path.Combine(DataDirectory(), "places-in.tsv.gz"), _ct).FirstAsync(_ct);
        Assert.Equal(("IN", "India"), (india.CountryCode, india.Country));

        var world = await PlaceSeeder.ReadRowsAsync(Path.Combine(DataDirectory(), "places-world.tsv.gz"), _ct)
            .Where(r => r.CountryCode == "IN").AnyAsync(_ct);
        Assert.False(world);
    }

    private static string DataDirectory()
    {
        for (var dir = new DirectoryInfo(AppContext.BaseDirectory); dir is not null; dir = dir.Parent)
        {
            var data = Path.Combine(dir.FullName, "backend", "data");
            if (Directory.Exists(data))
            {
                return data;
            }

            if (File.Exists(Path.Combine(dir.FullName, "JyotishKalash.sln")))
            {
                return Path.Combine(dir.FullName, "data");
            }
        }

        throw new DirectoryNotFoundException("backend/data not found.");
    }
}
