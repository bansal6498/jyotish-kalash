using JyotishKalash.Infrastructure.Astrology;

namespace JyotishKalash.UnitTests.Astrology;

public sealed class ChangeFinderTests
{
    private static readonly DateTimeOffset Start = new(2026, 12, 2, 7, 3, 0, TimeSpan.FromMinutes(330));

    [Theory]
    [InlineData(1)]
    [InlineData(37)]
    [InlineData(700)]
    [InlineData(1799)]
    [InlineData(1800)]
    public async Task Finds_the_first_changed_minute(int minutes)
    {
        var change = Start.AddMinutes(minutes);
        var calls = 0;
        var found = await ChangeFinder.FindFirstChangeAsync(Start, Start.AddHours(30), 24, t =>
        {
            Interlocked.Increment(ref calls);
            return Task.FromResult(t >= change ? 25 : 24);
        });

        Assert.Equal(change, found);
        Assert.InRange(calls, 1, 40);
    }

    [Fact]
    public async Task Returns_null_when_nothing_changes()
    {
        var found = await ChangeFinder.FindFirstChangeAsync(Start, Start.AddHours(30), 24, _ => Task.FromResult(24));
        Assert.Null(found);
    }

    [Fact]
    public async Task Skipped_value_still_finds_the_first_change()
    {
        // Kshaya tithi: 24 → 25 at +100 min → 26 at +200 min.
        var found = await ChangeFinder.FindFirstChangeAsync(Start, Start.AddHours(30), 24,
            t => Task.FromResult(t >= Start.AddMinutes(200) ? 26 : t >= Start.AddMinutes(100) ? 25 : 24));
        Assert.Equal(Start.AddMinutes(100), found);
    }
}
