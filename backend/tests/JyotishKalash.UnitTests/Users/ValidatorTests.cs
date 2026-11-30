using FluentValidation.TestHelper;
using JyotishKalash.Application.Common;
using JyotishKalash.Application.Users;
using JyotishKalash.Domain.Common;

namespace JyotishKalash.UnitTests.Users;

public sealed class ValidatorTests
{
    private static readonly BirthProfileRequest ValidProfile = new(
        "Self", "Priya", Gender.Female, new DateOnly(1994, 8, 17), new TimeOnly(14, 35), false,
        "Kanpur, Uttar Pradesh", 26.46523, 80.34975, "Asia/Kolkata", true);

    private static readonly AddressRequest ValidAddress = new(
        "Priya", "98765 43210", "12/4 Civil Lines", null, "Kanpur", "Uttar Pradesh", "208001", null, true);

    private readonly BirthProfileRequestValidator _profiles = new(TestDb.Clock());
    private readonly AddressRequestValidator _addresses = new();

    [Fact]
    public void ValidBirthProfile_Passes() => _profiles.TestValidate(ValidProfile).ShouldNotHaveAnyValidationErrors();

    [Fact]
    public void BirthTime_RequiredUnlessUnknown()
    {
        _profiles.TestValidate(ValidProfile with { BirthTime = null }).ShouldHaveValidationErrorFor(x => x.BirthTime);
        _profiles.TestValidate(ValidProfile with { BirthTime = null, TimeUnknown = true }).ShouldNotHaveAnyValidationErrors();
    }

    [Theory]
    [InlineData("India Standard Time")] // Windows id
    [InlineData("Mars/Olympus")]
    [InlineData("")]
    public void TimeZone_MustBeIana(string zone) =>
        _profiles.TestValidate(ValidProfile with { TimeZoneId = zone }).ShouldHaveValidationErrorFor(x => x.TimeZoneId);

    [Fact]
    public void BirthDate_InFuture_Fails() =>
        _profiles.TestValidate(ValidProfile with { BirthDate = new DateOnly(2027, 1, 1) }).ShouldHaveValidationErrorFor(x => x.BirthDate);

    [Theory]
    [InlineData(91, 80)]
    [InlineData(26, 181)]
    public void Coordinates_OutOfRange_Fail(double lat, double lon)
    {
        var result = _profiles.TestValidate(ValidProfile with { Latitude = lat, Longitude = lon });
        Assert.False(result.IsValid);
    }

    [Fact]
    public void ValidAddress_Passes() => _addresses.TestValidate(ValidAddress).ShouldNotHaveAnyValidationErrors();

    [Theory]
    [InlineData("12345")]
    [InlineData("5987654321")] // Indian mobiles start 6-9
    [InlineData("+14155550123")]
    public void Address_BadPhone_Fails(string phone) =>
        _addresses.TestValidate(ValidAddress with { Phone = phone }).ShouldHaveValidationErrorFor(x => x.Phone);

    [Theory]
    [InlineData("012345")]
    [InlineData("20800")]
    [InlineData("20800A")]
    public void Address_BadPincode_Fails(string pincode) =>
        _addresses.TestValidate(ValidAddress with { Pincode = pincode }).ShouldHaveValidationErrorFor(x => x.Pincode);

    [Theory]
    [InlineData("9876543210", "+919876543210")]
    [InlineData("+91 98765-43210", "+919876543210")]
    [InlineData("09876543210", "+919876543210")]
    [InlineData("919876543210", "+919876543210")]
    [InlineData("1234567890", null)]
    [InlineData("", null)]
    public void NormaliseIndianMobile(string input, string? expected) =>
        Assert.Equal(expected, PhoneNumbers.NormaliseIndianMobile(input));
}
