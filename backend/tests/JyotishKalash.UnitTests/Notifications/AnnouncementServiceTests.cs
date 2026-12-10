using JyotishKalash.Application.Notifications;
using JyotishKalash.Domain.Admins;
using JyotishKalash.Domain.Common;
using JyotishKalash.Domain.Notifications;
using JyotishKalash.Domain.Users;
using Microsoft.EntityFrameworkCore;

namespace JyotishKalash.UnitTests.Notifications;

public sealed class AnnouncementServiceTests : NotificationTestBase
{
    private readonly Guid _admin;

    public AnnouncementServiceTests()
    {
        var admin = new AdminUser { Name = "Owner", Email = "owner@test.local", Role = AdminRole.Owner };
        Db.AdminUsers.Add(admin);
        Db.SaveChanges();
        _admin = admin.Id;
    }

    private AnnouncementService Service() => new(Db, Notifications(), new JyotishKalash.Application.Common.AuditLogger(Db, Clock), Scheduler());

    private static AnnouncementRequest Request(AnnouncementAudience audience = AnnouncementAudience.All, PreferredLanguage? language = null, NotificationCategory category = NotificationCategory.Updates) =>
        new("Diwali timings", "दीवाली का समय", "Open all week.", "पूरे सप्ताह उपलब्ध।", audience, language, category);

    [Fact]
    public async Task An_announcement_to_a_language_reaches_only_those_users()
    {
        var english = AddUser("+919800000001");
        var hindi = AddUser("+919800000002", PreferredLanguage.Hi);
        AddDevice(english, "tok-en");
        AddDevice(hindi, "tok-hi", PreferredLanguage.Hi);

        var sent = await Service().SendAsync(_admin, Request(AnnouncementAudience.Language, PreferredLanguage.Hi), Ct);

        Assert.Equal((1, 1), (sent.RecipientCount, sent.PushCount));
        Assert.Equal("दीवाली का समय", Push.Sent.Single().Title);
        Assert.Empty(await StoredAsync(english));
        Assert.Equal(NotificationType.Announcement, Assert.Single(await StoredAsync(hindi)).Type);
        Assert.Equal("Owner", sent.SentBy);
    }

    [Fact]
    public async Task Marketing_reaches_only_users_who_opted_in_and_updates_all_but_those_who_opted_out()
    {
        var optedIn = AddUser("+919800000001");
        var neutral = AddUser("+919800000002");
        var optedOutOfUpdates = AddUser("+919800000003");
        await My().SaveSettingsAsync(optedIn, new NotificationSettingsDto(true, true, true, true), Ct);
        await My().SaveSettingsAsync(optedOutOfUpdates, new NotificationSettingsDto(true, true, false, false), Ct);

        var marketing = await Service().PreviewAsync(Request(category: NotificationCategory.Marketing), Ct);
        var updates = await Service().PreviewAsync(Request(), Ct);

        Assert.Equal((3, 1, 2), (marketing.Matching, marketing.Recipients, marketing.OptedOut));
        Assert.Equal((3, 2, 1), (updates.Matching, updates.Recipients, updates.OptedOut));

        await Service().SendAsync(_admin, Request(category: NotificationCategory.Marketing), Ct);
        Assert.Single(await StoredAsync(optedIn));
        Assert.Empty(await StoredAsync(neutral));
    }

    [Fact]
    public async Task Blocked_users_are_not_in_the_audience_and_the_preview_counts_devices()
    {
        var active = AddUser("+919800000001");
        var blocked = AddUser("+919800000002");
        (await Db.Users.FindAsync([blocked], Ct))!.Status = UserStatus.Blocked;
        await Db.SaveChangesAsync(Ct);
        AddDevice(active, "a1");
        AddDevice(active, "a2");
        AddDevice(blocked, "b1");

        var preview = await Service().PreviewAsync(Request(), Ct);

        Assert.Equal((1, 1, 0, 2), (preview.Matching, preview.Recipients, preview.OptedOut, preview.Devices));
    }

    [Fact]
    public async Task History_lists_sent_announcements_newest_first()
    {
        AddUser("+919800000001");
        await Service().SendAsync(_admin, Request(), Ct);
        Clock.Advance(TimeSpan.FromHours(1));
        await Service().SendAsync(_admin, Request(category: NotificationCategory.Marketing), Ct);

        var page = await Service().ListAsync(new AnnouncementsQuery(), Ct);

        Assert.Equal(2, page.TotalCount);
        Assert.Equal(NotificationCategory.Marketing, page.Items[0].Category);
        Assert.Contains(await Db.AuditLogs.Select(a => a.Action).ToListAsync(Ct), a => a == "announcement.send");
    }

    [Fact]
    public void A_language_audience_needs_a_language()
    {
        var validator = new AnnouncementRequestValidator();
        Assert.False((await_(validator, Request(AnnouncementAudience.Language))).IsValid);
        Assert.True((await_(validator, Request(AnnouncementAudience.Language, PreferredLanguage.En))).IsValid);
        Assert.False((await_(validator, Request(AnnouncementAudience.All, PreferredLanguage.En))).IsValid);
        Assert.False((await_(validator, Request(category: NotificationCategory.Payment))).IsValid);
    }

    private static FluentValidation.Results.ValidationResult await_(AnnouncementRequestValidator v, AnnouncementRequest r) => v.Validate(r);
}
