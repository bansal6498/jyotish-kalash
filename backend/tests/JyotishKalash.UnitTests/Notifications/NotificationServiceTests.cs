using JyotishKalash.Application.Notifications;
using JyotishKalash.Domain.Common;
using JyotishKalash.Domain.Notifications;
using Microsoft.EntityFrameworkCore;

namespace JyotishKalash.UnitTests.Notifications;

public sealed class NotificationServiceTests : NotificationTestBase
{
    [Fact]
    public async Task Each_device_gets_the_push_in_its_own_language_and_the_inbox_keeps_both()
    {
        var user = AddUser("+919800000001");
        AddDevice(user, "tok-en");
        AddDevice(user, "tok-hi", PreferredLanguage.Hi);

        var result = await Notifications().NotifyAsync(new NotifyRequest(user, Template()), Ct);

        Assert.True(result.Stored);
        Assert.Equal(2, result.PushesSent);
        Assert.Equal("Title", Push.Sent.Single(m => m.Token == "tok-en").Title);
        Assert.Equal("शीर्षक", Push.Sent.Single(m => m.Token == "tok-hi").Title);
        var stored = Assert.Single(await StoredAsync(user));
        Assert.Equal(("Title", "शीर्षक"), (stored.TitleEn, stored.TitleHi));
        var data = Push.Sent[0].Data;
        Assert.Equal("/consultations/1", data["path"]);
        Assert.Equal("bookingConfirmed", data["type"]);
        Assert.Equal(stored.Id.ToString(), data["notificationId"]);
    }

    [Fact]
    public async Task Marketing_is_off_until_the_user_opts_in()
    {
        var user = AddUser("+919800000001");
        AddDevice(user, "tok");

        var off = await Notifications().NotifyAsync(new NotifyRequest(user, Template(NotificationCategory.Marketing)), Ct);
        Assert.Equal(NotifySkipReason.OptedOut, off.Skipped);
        Assert.Empty(Push.Sent);
        Assert.Empty(await StoredAsync(user));

        await My().SaveSettingsAsync(user, new NotificationSettingsDto(true, true, true, true), Ct);
        var on = await Notifications().NotifyAsync(new NotifyRequest(user, Template(NotificationCategory.Marketing)), Ct);
        Assert.True(on.Stored);
        Assert.Single(Push.Sent);
    }

    [Fact]
    public async Task A_category_switched_off_sends_nothing()
    {
        var user = AddUser("+919800000001");
        AddDevice(user, "tok");
        await My().SaveSettingsAsync(user, new NotificationSettingsDto(false, true, true, false), Ct);

        var result = await Notifications().NotifyAsync(new NotifyRequest(user, Template()), Ct);

        Assert.Equal(NotifySkipReason.OptedOut, result.Skipped);
        Assert.Empty(Push.Sent);
    }

    [Fact]
    public async Task The_same_dedupe_key_sends_once()
    {
        var user = AddUser("+919800000001");
        AddDevice(user, "tok");
        var request = new NotifyRequest(user, Template(), "once");

        var first = await Notifications().NotifyAsync(request, Ct);
        var second = await Notifications().NotifyAsync(request, Ct);

        Assert.True(first.Stored);
        Assert.Equal(NotifySkipReason.Duplicate, second.Skipped);
        Assert.Single(Push.Sent);
        Assert.Single(await StoredAsync(user));
    }

    [Fact]
    public async Task A_token_firebase_reports_invalid_is_deleted_and_the_others_kept()
    {
        var user = AddUser("+919800000001");
        AddDevice(user, "dead");
        AddDevice(user, "alive");
        Push.InvalidTokens.Add("dead");

        var result = await Notifications().NotifyAsync(new NotifyRequest(user, Template()), Ct);

        Assert.Equal(1, result.PushesSent);
        Assert.Equal(["alive"], await Db.DeviceTokens.Select(d => d.Token).ToListAsync(Ct));
    }

    [Fact]
    public async Task Without_firebase_credentials_the_notification_is_still_stored_for_the_inbox()
    {
        var user = AddUser("+919800000001");
        AddDevice(user, "tok");
        Push.IsConfigured = false;

        var result = await Notifications().NotifyAsync(new NotifyRequest(user, Template()), Ct);

        Assert.True(result.Stored);
        Assert.Equal(0, result.PushesSent);
        Assert.Empty(Push.Sent);
    }

    [Fact]
    public async Task An_unknown_user_is_skipped()
    {
        var result = await Notifications().NotifyAsync(new NotifyRequest(Guid.NewGuid(), Template()), Ct);
        Assert.Equal(NotifySkipReason.UserNotFound, result.Skipped);
    }

    [Fact]
    public async Task Sending_to_many_leaves_out_users_who_opted_out()
    {
        var a = AddUser("+919800000001");
        var b = AddUser("+919800000002");
        AddDevice(a, "tok-a");
        AddDevice(b, "tok-b");
        await My().SaveSettingsAsync(b, new NotificationSettingsDto(true, true, false, false), Ct);

        var outcome = await Notifications().NotifyManyAsync([a, b], Template(NotificationCategory.Updates), Ct);

        Assert.Equal(1, outcome.Recipients);
        Assert.Equal(["tok-a"], Push.Sent.Select(m => m.Token));
    }
}
