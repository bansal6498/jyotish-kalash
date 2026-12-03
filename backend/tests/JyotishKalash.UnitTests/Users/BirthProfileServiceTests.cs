using JyotishKalash.Application.Common;
using JyotishKalash.Application.Users;
using JyotishKalash.Domain.Common;
using JyotishKalash.Domain.Users;
using JyotishKalash.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Time.Testing;

namespace JyotishKalash.UnitTests.Users;

public sealed class BirthProfileServiceTests
{
    private readonly CancellationToken _ct = TestContext.Current.CancellationToken;
    private readonly FakeTimeProvider _clock = TestDb.Clock();
    private readonly AppDbContext _db;
    private readonly BirthProfileService _service;
    private readonly Guid _userId;

    public BirthProfileServiceTests()
    {
        _db = TestDb.Create(_clock);
        _service = new BirthProfileService(_db);
        var user = new User { PhoneNumber = "+919876543210", FirebaseUid = "uid-1" };
        _db.Users.Add(user);
        _db.SaveChanges();
        _userId = user.Id;
    }

    private static BirthProfileRequest Request(string name, bool isPrimary = false) =>
        new("Family", name, Gender.Female, new DateOnly(1990, 1, 1), new TimeOnly(6, 30), false,
            "Kanpur, Uttar Pradesh", 26.46, 80.35, "Asia/Kolkata", isPrimary);

    private async Task<BirthProfileDto> AddAsync(string name, bool isPrimary = false)
    {
        var dto = await _service.CreateAsync(_userId, Request(name, isPrimary), _ct);
        _clock.Advance(TimeSpan.FromSeconds(1)); // distinct CreatedAt for ordering
        return dto;
    }

    private Task<List<string>> PrimaryNamesAsync() =>
        _db.BirthProfiles.Where(p => p.UserId == _userId && p.IsPrimary).Select(p => p.Name).ToListAsync(_ct);

    [Fact]
    public async Task FirstProfile_BecomesPrimary_EvenIfNotRequested()
    {
        var created = await AddAsync("A");

        Assert.True(created.IsPrimary);
    }

    [Fact]
    public async Task NewProfileMarkedPrimary_MovesPrimaryFlag()
    {
        await AddAsync("A");
        await AddAsync("B", isPrimary: true);

        Assert.Equal(["B"], await PrimaryNamesAsync());
    }

    [Fact]
    public async Task NewProfileNotPrimary_KeepsExistingPrimary()
    {
        await AddAsync("A");
        await AddAsync("B");

        Assert.Equal(["A"], await PrimaryNamesAsync());
    }

    [Fact]
    public async Task UpdateWithIsPrimaryFalse_OnOnlyPrimary_StaysPrimary()
    {
        var a = await AddAsync("A");
        await AddAsync("B");

        var updated = await _service.UpdateAsync(_userId, a.Id, Request("A2", isPrimary: false), _ct);

        Assert.True(updated.IsPrimary);
        Assert.Equal(["A2"], await PrimaryNamesAsync());
    }

    [Fact]
    public async Task DeletingPrimary_PromotesOldestRemaining()
    {
        await AddAsync("A");
        var b = await AddAsync("B", isPrimary: true);
        await AddAsync("C");

        await _service.DeleteAsync(_userId, b.Id, _ct);

        Assert.Equal(["A"], await PrimaryNamesAsync());
    }

    [Fact]
    public async Task EleventhProfile_IsRejected()
    {
        for (var i = 0; i < BirthProfile.MaxPerUser; i++)
        {
            await AddAsync($"P{i}");
        }

        var ex = await Assert.ThrowsAsync<ConflictException>(() => _service.CreateAsync(_userId, Request("Extra"), _ct));
        Assert.Equal("birth_profile.limit_reached", ex.Code);
    }

    [Fact]
    public async Task SameBirth_IsRejected_WhateverTheLabelGenderOrPlaceText()
    {
        await AddAsync("Asha Devi");

        var again = Request(" asha  DEVI ") with
        {
            Label = "कुंडली",
            Gender = Gender.Male,
            BirthTime = new TimeOnly(6, 30, 45),
            PlaceName = "कानपुर",
            Latitude = 26.4604,
        };
        var ex = await Assert.ThrowsAsync<ConflictException>(() => _service.CreateAsync(_userId, again, _ct));
        Assert.Equal("birth_profile.duplicate", ex.Code);
        Assert.Equal(1, await _db.BirthProfiles.CountAsync(_ct));
    }

    [Fact]
    public async Task DifferentTimeOrPlace_IsNotADuplicate()
    {
        await AddAsync("A");

        await _service.CreateAsync(_userId, Request("A") with { BirthTime = new TimeOnly(6, 31) }, _ct);
        await _service.CreateAsync(_userId, Request("A") with { Latitude = 26.5 }, _ct);
        await _service.CreateAsync(_userId, Request("A") with { TimeUnknown = true }, _ct);

        Assert.Equal(4, await _db.BirthProfiles.CountAsync(_ct));
    }

    [Fact]
    public async Task UpdateToAnotherProfilesBirth_IsRejected_ButSavingItselfIsFine()
    {
        var a = await AddAsync("A");
        var b = await AddAsync("B");

        await _service.UpdateAsync(_userId, a.Id, Request("A") with { Label = "Self" }, _ct);
        var ex = await Assert.ThrowsAsync<ConflictException>(() => _service.UpdateAsync(_userId, b.Id, Request("A"), _ct));
        Assert.Equal("birth_profile.duplicate", ex.Code);
    }

    [Fact]
    public async Task OtherUsersProfile_IsNotFound()
    {
        var other = new User { PhoneNumber = "+919812345678", FirebaseUid = "uid-2" };
        _db.Users.Add(other);
        await _db.SaveChangesAsync(_ct);
        var theirs = await _service.CreateAsync(other.Id, Request("Theirs"), _ct);

        await Assert.ThrowsAsync<NotFoundException>(() => _service.GetAsync(_userId, theirs.Id, _ct));
        await Assert.ThrowsAsync<NotFoundException>(() => _service.DeleteAsync(_userId, theirs.Id, _ct));
    }

    [Fact]
    public async Task TimeUnknown_ClearsBirthTime()
    {
        var created = await _service.CreateAsync(_userId, Request("A") with { TimeUnknown = true }, _ct);

        Assert.Null(created.BirthTime);
    }

    [Fact]
    public async Task BlockedUser_IsRefused()
    {
        var user = await _db.Users.SingleAsync(u => u.Id == _userId, _ct);
        user.Status = UserStatus.Blocked;
        await _db.SaveChangesAsync(_ct);

        var ex = await Assert.ThrowsAsync<ForbiddenException>(() => _service.ListAsync(_userId, _ct));
        Assert.Equal("user.blocked", ex.Code);
    }
}
