using JyotishKalash.Application.Settings;

namespace JyotishKalash.UnitTests.Admin;

public sealed class AppSettingsTests
{
    [Theory]
    [InlineData("9876543210", "+919876543210")]
    [InlineData("+91 98765 43210", "+919876543210")]
    [InlineData("09876543210", "+919876543210")]
    [InlineData("0512-2345678", "+915122345678")] // landline with STD code
    [InlineData("12345", null)]
    [InlineData("0000000000", null)]
    [InlineData("", null)]
    public void NormaliseSupportPhone(string input, string? expected) =>
        Assert.Equal(expected, AppSettingsService.NormaliseSupportPhone(input));

    [Fact]
    public void Validator_AcceptsEmptySettings()
    {
        var result = new AppSettingsDtoValidator().Validate(Empty());

        Assert.True(result.IsValid);
    }

    [Fact]
    public void Validator_RequiresBothMessages_WhenMaintenanceIsOn()
    {
        var result = new AppSettingsDtoValidator().Validate(Empty() with { MaintenanceEnabled = true, MaintenanceMessageEn = "Back soon" });

        Assert.Equal(["MaintenanceMessageHi"], result.Errors.Select(e => e.PropertyName));
    }

    [Theory]
    [InlineData("1.0.0", true)]
    [InlineData("12.3.45", true)]
    [InlineData("1.0", false)]
    [InlineData("v1.0.0", false)]
    public void Validator_MinAppVersion(string version, bool valid)
    {
        var result = new AppSettingsDtoValidator().Validate(Empty() with { MinAppVersion = version });

        Assert.Equal(valid, result.IsValid);
    }

    [Theory]
    [InlineData("https://example.com/privacy", true)]
    [InlineData("http://example.com/privacy", false)]
    [InlineData("example.com", false)]
    public void Validator_LinksMustBeHttps(string url, bool valid)
    {
        var result = new AppSettingsDtoValidator().Validate(Empty() with { PrivacyPolicyUrl = url });

        Assert.Equal(valid, result.IsValid);
    }

    private static AppSettingsDto Empty() => new(null, null, null, null, null, null, null, false, null, null, null);
}
