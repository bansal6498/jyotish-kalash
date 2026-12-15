using JyotishKalash.Application.Common;
using JyotishKalash.Application.Notifications;
using JyotishKalash.Domain.Common;
using JyotishKalash.Domain.Notifications;
using Microsoft.EntityFrameworkCore;

namespace JyotishKalash.UnitTests.Notifications;

public sealed class DeviceAndInboxTests : NotificationTestBase
{
    private static RegisterDeviceRequest Register(string token, PreferredLanguage language = PreferredLanguage.En) =>
        new(token, DevicePlatform.Android, "0.1.0", language);

    [Fact]
    public async Task Registering_saves_the_token_and_makes_its_language_the_accounts_language()
    {
        var user = AddUser("+919800000001");

        await My().RegisterDeviceAsync(user, Register("tok-1", PreferredLanguage.Hi), Ct);
        await My().RegisterDeviceAsync(user, Register("tok-1", PreferredLanguage.Hi), Ct);

        var device = await Db.DeviceTokens.SingleAsync(Ct);
        Assert.Equal((user, PreferredLanguage.Hi), (device.UserId, device.Language));
        Assert.Equal(PreferredLanguage.Hi, (await Db.Users.FindAsync([user], Ct))!.PreferredLanguage);
    }

    [Fact]
    public async Task A_token_that_logs_in_as_someone_else_moves_to_them()
    {
        var first = AddUser("+919800000001");
        var second = AddUser("+919800000002");

        await My().RegisterDeviceAsync(first, Register("shared"), Ct);
        await My().RegisterDeviceAsync(second, Register("shared"), Ct);

        Assert.Equal(second, (await Db.DeviceTokens.SingleAsync(Ct)).UserId);
    }

    [Fact]
    public async Task A_user_keeps_at_most_ten_devices_and_the_least_recent_go_first()
    {
        var user = AddUser("+919800000001");
        for (var i = 0; i < 12; i++)
        {
            await My().RegisterDeviceAsync(user, Register($"tok-{i}"), Ct);
            Clock.Advance(TimeSpan.FromMinutes(1));
        }

        var tokens = await Db.DeviceTokens.Select(d => d.Token).ToListAsync(Ct);
        Assert.Equal(10, tokens.Count);
        Assert.DoesNotContain("tok-0", tokens);
        Assert.Contains("tok-11", tokens);
    }

    [Fact]
    public async Task Unregistering_removes_only_my_token_and_ignores_unknown_ones()
    {
        var mine = AddUser("+919800000001");
        var other = AddUser("+919800000002");
        AddDevice(mine, "tok-mine");
        AddDevice(other, "tok-other");

        await My().UnregisterDeviceAsync(mine, "tok-other", Ct);
        await My().UnregisterDeviceAsync(mine, "nope", Ct);
        await My().UnregisterDeviceAsync(mine, "tok-mine", Ct);

        Assert.Equal(["tok-other"], await Db.DeviceTokens.Select(d => d.Token).ToListAsync(Ct));
    }

    [Fact]
    public async Task The_inbox_lists_newest_first_counts_unread_and_marks_read()
    {
        var user = AddUser("+919800000001");
        var other = AddUser("+919800000002");
        for (var i = 1; i <= 3; i++)
        {
            await Notifications().NotifyAsync(new NotifyRequest(user, Template(), $"k{i}"), Ct);
            Clock.Advance(TimeSpan.FromMinutes(1));
        }

        await Notifications().NotifyAsync(new NotifyRequest(other, Template(), "x"), Ct);

        Assert.Equal(3, (await My().UnreadCountAsync(user, Ct)).Count);
        var page = await My().ListAsync(user, new MyNotificationsQuery(), Ct);
        Assert.Equal(3, page.TotalCount);
        Assert.Equal("/consultations/1", page.Items[0].Path);
        Assert.True(page.Items[0].SentAt > page.Items[2].SentAt);

        await My().MarkReadAsync(user, page.Items[0].Id, Ct);
        Assert.Equal(2, (await My().UnreadCountAsync(user, Ct)).Count);
        Assert.Single((await My().ListAsync(user, new MyNotificationsQuery { UnreadOnly = false }, Ct)).Items, n => n.ReadAt is not null);

        await My().MarkAllReadAsync(user, Ct);
        Assert.Equal(0, (await My().UnreadCountAsync(user, Ct)).Count);
        Assert.Equal(1, (await My().UnreadCountAsync(other, Ct)).Count);
    }

    [Fact]
    public async Task Another_users_notification_cannot_be_read()
    {
        var user = AddUser("+919800000001");
        var other = AddUser("+919800000002");
        await Notifications().NotifyAsync(new NotifyRequest(other, Template()), Ct);
        var id = (await StoredAsync(other)).Single().Id;

        await Assert.ThrowsAsync<NotFoundException>(() => My().MarkReadAsync(user, id, Ct));
    }

    [Fact]
    public async Task Settings_default_to_marketing_off_and_are_saved()
    {
        var user = AddUser("+919800000001");
        Assert.Equal(new NotificationSettingsDto(true, true, true, false), await My().GetSettingsAsync(user, Ct));

        await My().SaveSettingsAsync(user, new NotificationSettingsDto(true, false, true, true), Ct);
        Assert.Equal(new NotificationSettingsDto(true, false, true, true), await My().GetSettingsAsync(user, Ct));
    }
}
