using JyotishKalash.Application.Consultations;
using JyotishKalash.Domain.Consultations;

namespace JyotishKalash.UnitTests.Consultations;

public sealed class ConsultationValidatorTests
{
    [Theory]
    [InlineData("https://meet.google.com/abc-defg-hij", true)]
    [InlineData("https://meet.google.com/abc-defg-hij?authuser=1", true)]
    [InlineData(null, true)]
    [InlineData("", true)]
    [InlineData("http://meet.google.com/abc-defg-hij", false)]
    [InlineData("https://evil.example/abc-defg-hij", false)]
    [InlineData("https://meet.google.com.evil.example/abc-defg-hij", false)]
    [InlineData("https://meet.google.com/abcdefghij", false)]
    public void Meet_link_must_be_a_google_meet_url(string? link, bool valid) =>
        Assert.Equal(valid, new SetMeetLinkRequestValidator().Validate(new SetMeetLinkRequest(link)).IsValid);

    [Fact]
    public void Availability_windows_must_not_overlap_on_a_day()
    {
        var validator = new SaveAvailabilityRequestValidator();
        AvailabilityWindowDto W(DayOfWeek d, int from, int to, bool active = true) => new(d, new TimeOnly(from, 0), new TimeOnly(to, 0), active);

        Assert.True(validator.Validate(new SaveAvailabilityRequest([W(DayOfWeek.Monday, 10, 13), W(DayOfWeek.Monday, 13, 19), W(DayOfWeek.Tuesday, 10, 19)])).IsValid);
        Assert.False(validator.Validate(new SaveAvailabilityRequest([W(DayOfWeek.Monday, 10, 14), W(DayOfWeek.Monday, 13, 19)])).IsValid);
        Assert.False(validator.Validate(new SaveAvailabilityRequest([W(DayOfWeek.Monday, 19, 10)])).IsValid);
        Assert.True(validator.Validate(new SaveAvailabilityRequest([W(DayOfWeek.Monday, 10, 14), W(DayOfWeek.Monday, 13, 19, active: false)])).IsValid);
    }

    [Theory]
    [InlineData(30, 2100_00, true)]
    [InlineData(7, 2100_00, false)]
    [InlineData(32, 2100_00, false)]
    [InlineData(30, 0, false)]
    [InlineData(30, 100_000_01, false)]
    public void Type_duration_and_price_limits(int minutes, long paise, bool valid) =>
        Assert.Equal(valid, new SaveConsultationTypeRequestValidator()
            .Validate(new SaveConsultationTypeRequest("Video", "वीडियो", minutes, ConsultationMode.Video, paise, true, 0)).IsValid);
}
