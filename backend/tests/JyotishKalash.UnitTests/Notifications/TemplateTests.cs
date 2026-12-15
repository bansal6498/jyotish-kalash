using JyotishKalash.Application.Notifications;

namespace JyotishKalash.UnitTests.Notifications;

public sealed class TemplateTests
{
    private static readonly TimeSpan Ist = TimeSpan.FromMinutes(330);
    private static readonly DateTimeOffset Tuesday = new(2026, 12, 15, 16, 30, 0, Ist);
    private static readonly Guid Id = Guid.NewGuid();

    [Theory]
    [InlineData(210000, "₹2,100")]
    [InlineData(99900, "₹999")]
    [InlineData(12345600, "₹1,23,456")]
    [InlineData(100000000, "₹10,00,000")]
    [InlineData(210050, "₹2,100.50")]
    [InlineData(500, "₹5")]
    public void Rupees_use_indian_grouping(long paise, string expected) =>
        Assert.Equal(expected, NotificationTemplates.Rupees(paise));

    [Fact]
    public void Times_read_naturally_in_both_languages()
    {
        Assert.Equal("Tue 15 Dec, 4:30 PM", NotificationTemplates.WhenEn(Tuesday));
        Assert.Equal("मंगलवार, 15 दिसंबर, शाम 4:30 बजे", NotificationTemplates.WhenHi(Tuesday));
        Assert.Equal("रात 12:05 बजे", NotificationTemplates.TimeHi(new DateTimeOffset(2026, 12, 15, 0, 5, 0, Ist)));
    }

    [Fact]
    public void Every_template_has_text_in_both_languages_that_fits_the_columns()
    {
        var all = new[]
        {
            NotificationTemplates.BookingConfirmed(Id, "C-7K3M9Q", "Video consultation", "वीडियो परामर्श", Tuesday),
            NotificationTemplates.MeetLinkAdded(Id, Tuesday),
            NotificationTemplates.Reminder24h(Id, "Video consultation", "वीडियो परामर्श", Tuesday),
            NotificationTemplates.Reminder15m(Id, "Video consultation", "वीडियो परामर्श", Tuesday),
            NotificationTemplates.BookingCancelled(Id, "C-7K3M9Q", Tuesday, byAstrologer: true, reason: "The astrologer is unwell."),
            NotificationTemplates.BookingCancelled(Id, "C-7K3M9Q", Tuesday, byAstrologer: false, reason: null),
            NotificationTemplates.BookingRescheduled(Id, "Video consultation", "वीडियो परामर्श", Tuesday),
            NotificationTemplates.RefundProcessed(Id, "Video consultation · C-7K3M9Q", 2100_00),
            NotificationTemplates.PaymentFailed("/consultations/x", "Video consultation · C-7K3M9Q", 2100_00),
        };

        foreach (var t in all)
        {
            var c = t.Content;
            Assert.All(new[] { c.TitleEn, c.TitleHi, c.BodyEn, c.BodyHi }, text => Assert.False(string.IsNullOrWhiteSpace(text)));
            Assert.InRange(c.TitleEn.Length, 1, 100);
            Assert.InRange(c.BodyEn.Length, 1, 500);
            Assert.NotNull(t.Data);
            Assert.StartsWith("/", t.Data!["path"], StringComparison.Ordinal);
        }
    }

    [Fact]
    public void A_cancellation_by_the_astrologer_shows_the_reason_and_the_refund()
    {
        var t = NotificationTemplates.BookingCancelled(Id, "C-1", Tuesday, byAstrologer: true, reason: "Unwell");
        Assert.Contains("Reason: Unwell", t.Content.BodyEn, StringComparison.Ordinal);
        Assert.Contains("कारण: Unwell", t.Content.BodyHi, StringComparison.Ordinal);
        Assert.Contains("refunded in full", t.Content.BodyEn, StringComparison.Ordinal);
    }

    [Fact]
    public void Hindi_texts_do_not_end_a_time_with_the_particle_ko()
    {
        var reminder = NotificationTemplates.Reminder24h(Id, "x", "वीडियो परामर्श", Tuesday).Content.BodyHi;
        Assert.DoesNotContain("बजे को", reminder, StringComparison.Ordinal);
    }
}
