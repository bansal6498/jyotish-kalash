using JyotishKalash.Application.Astrology;
using JyotishKalash.Application.Common;
using JyotishKalash.Domain.Common;
using JyotishKalash.Domain.Users;
using JyotishKalash.Infrastructure.Persistence;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Time.Testing;

namespace JyotishKalash.UnitTests.Astrology;

public sealed class KundliServiceTests
{
    private readonly CancellationToken _ct = TestContext.Current.CancellationToken;
    private readonly FakeTimeProvider _clock = TestDb.Clock();
    private readonly FakeAstrologyProvider _provider = new();
    private readonly AppDbContext _db;
    private readonly KundliService _service;
    private readonly Guid _userId;
    private readonly BirthProfile _profile;

    public KundliServiceTests()
    {
        _db = TestDb.Create(_clock);
        _service = new KundliService(_db, _provider, _clock, NullLogger<KundliService>.Instance);
        var user = new User { PhoneNumber = "+919876543210", FirebaseUid = "uid-1" };
        _profile = new BirthProfile
        {
            UserId = user.Id, Label = "Self", Name = "A", Gender = Gender.Male, BirthDateLocal = new DateOnly(1918, 10, 16),
            BirthTimeLocal = new TimeOnly(14, 20), PlaceName = "Bangalore", Latitude = 12.9716, Longitude = 77.5946,
            TimeZoneId = "Asia/Kolkata", IsPrimary = true,
        };
        _db.Users.Add(user);
        _db.BirthProfiles.Add(_profile);
        _db.SaveChanges();
        _userId = user.Id;
    }

    [Fact]
    public async Task First_view_calculates_and_saves_then_serves_from_cache()
    {
        var first = await _service.GetForUserAsync(_userId, _profile.Id, _ct);
        var second = await _service.GetForUserAsync(_userId, _profile.Id, _ct);

        Assert.Equal(1, _provider.ChartCalls);
        Assert.Single(_db.Charts);
        Assert.False(second.IsStale);
        Assert.Equal(first.Chart.Lagna, second.Chart.Lagna);
        Assert.Equal("Fake", second.Provider);
        Assert.Equal("LAHIRI", second.Settings.Ayanamsa);
    }

    [Fact]
    public async Task Changed_birth_details_recalculate()
    {
        await _service.GetForUserAsync(_userId, _profile.Id, _ct);
        _profile.BirthTimeLocal = new TimeOnly(14, 25);
        await _db.SaveChangesAsync(_ct);

        await _service.GetForUserAsync(_userId, _profile.Id, _ct);

        Assert.Equal(2, _provider.ChartCalls);
        Assert.Single(_db.Charts);
    }

    [Fact]
    public async Task Changed_settings_recalculate()
    {
        await _service.GetForUserAsync(_userId, _profile.Id, _ct);
        _provider.Settings = _provider.Settings with { DasaYearConvention = "Fixed360Days" };

        await _service.GetForUserAsync(_userId, _profile.Id, _ct);

        Assert.Equal(2, _provider.ChartCalls);
    }

    [Fact]
    public async Task Provider_down_serves_older_chart_as_stale()
    {
        await _service.GetForUserAsync(_userId, _profile.Id, _ct);
        _profile.BirthTimeLocal = new TimeOnly(15, 0);
        await _db.SaveChangesAsync(_ct);
        _provider.Down = true;

        var result = await _service.GetForUserAsync(_userId, _profile.Id, _ct);

        Assert.True(result.IsStale);
    }

    [Fact]
    public async Task Provider_down_and_nothing_cached_is_503()
    {
        _provider.Down = true;

        var ex = await Assert.ThrowsAsync<AstrologyUnavailableException>(() => _service.GetForUserAsync(_userId, _profile.Id, _ct));
        Assert.Equal(503, ex.StatusCode);
    }

    [Fact]
    public async Task Other_users_profile_is_not_found() =>
        await Assert.ThrowsAsync<NotFoundException>(() => _service.GetForAdminAsync(Guid.NewGuid(), _profile.Id, _ct));
}
