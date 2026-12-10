using JyotishKalash.Application.Common;
using JyotishKalash.Application.Consultations;
using JyotishKalash.Application.Users;
using JyotishKalash.Domain.Notifications;
using Microsoft.EntityFrameworkCore;

namespace JyotishKalash.Application.Notifications;

/// <summary>A user's devices, inbox and notification settings.</summary>
public sealed class MyNotificationService(IAppDbContext db, TimeProvider timeProvider, ConsultationScheduler scheduler)
{
    private const int MaxDevicesPerUser = 10;

    // ---------- Devices ----------

    /// <summary>
    /// Saves this phone's token for the user. A token seen before moves to this user (same phone, new login). The app
    /// language on the phone becomes the account's language: the language the app shows is the one the user chose.
    /// </summary>
    public async Task RegisterDeviceAsync(Guid userId, RegisterDeviceRequest request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);

        var user = await CurrentUser.GetActiveAsync(db, userId, cancellationToken);
        var now = timeProvider.GetUtcNow();
        user.PreferredLanguage = request.Language;

        var device = await db.DeviceTokens.FirstOrDefaultAsync(d => d.Token == request.Token, cancellationToken);
        if (device is null)
        {
            device = new DeviceToken { Token = request.Token, UserId = userId };
            db.DeviceTokens.Add(device);
        }

        device.UserId = userId;
        device.Platform = request.Platform;
        device.AppVersion = request.AppVersion;
        device.Language = request.Language;
        device.LastSeenAt = now;

        try
        {
            await db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException)
        {
            // The same token registered twice at once; the other request stored it, so the data is already there.
            db.ClearChangeTracker();
            return;
        }

        // A user keeps at most a few phones; the ones not seen for longest go first.
        var extra = await db.DeviceTokens
            .Where(d => d.UserId == userId)
            .OrderByDescending(d => d.LastSeenAt)
            .Skip(MaxDevicesPerUser)
            .ToListAsync(cancellationToken);
        if (extra.Count > 0)
        {
            db.DeviceTokens.RemoveRange(extra);
            await db.SaveChangesAsync(cancellationToken);
        }
    }

    /// <summary>Forgets a phone (logout, or notifications switched off). Safe to call for an unknown token.</summary>
    public async Task UnregisterDeviceAsync(Guid userId, string token, CancellationToken cancellationToken)
    {
        var device = await db.DeviceTokens.FirstOrDefaultAsync(d => d.Token == token && d.UserId == userId, cancellationToken);
        if (device is null)
        {
            return;
        }

        db.DeviceTokens.Remove(device);
        await db.SaveChangesAsync(cancellationToken);
    }

    // ---------- Inbox ----------

    public async Task<PagedResult<NotificationDto>> ListAsync(Guid userId, MyNotificationsQuery query, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(query);

        var mine = db.Notifications.AsNoTracking().Where(n => n.UserId == userId);
        if (query.UnreadOnly)
        {
            mine = mine.Where(n => n.ReadAt == null);
        }

        var total = await mine.CountAsync(cancellationToken);
        var page = await mine.OrderByDescending(n => n.SentAt).ThenByDescending(n => n.Id)
            .Skip((query.Page - 1) * query.PageSize).Take(query.PageSize)
            .ToListAsync(cancellationToken);
        return new PagedResult<NotificationDto>(page.Select(ToDto).ToList(), query.Page, query.PageSize, total);
    }

    public async Task<UnreadCountDto> UnreadCountAsync(Guid userId, CancellationToken cancellationToken) =>
        new(await db.Notifications.AsNoTracking().CountAsync(n => n.UserId == userId && n.ReadAt == null, cancellationToken));

    public async Task MarkReadAsync(Guid userId, Guid id, CancellationToken cancellationToken)
    {
        var notification = await db.Notifications.FirstOrDefaultAsync(n => n.Id == id && n.UserId == userId, cancellationToken)
            ?? throw new NotFoundException("Notification");
        if (notification.ReadAt is null)
        {
            notification.ReadAt = timeProvider.GetUtcNow();
            await db.SaveChangesAsync(cancellationToken);
        }
    }

    public async Task MarkAllReadAsync(Guid userId, CancellationToken cancellationToken)
    {
        var unread = await db.Notifications.Where(n => n.UserId == userId && n.ReadAt == null).ToListAsync(cancellationToken);
        if (unread.Count == 0)
        {
            return;
        }

        var now = timeProvider.GetUtcNow();
        foreach (var notification in unread)
        {
            notification.ReadAt = now;
        }

        await db.SaveChangesAsync(cancellationToken);
    }

    // ---------- Settings ----------

    public async Task<NotificationSettingsDto> GetSettingsAsync(Guid userId, CancellationToken cancellationToken) =>
        NotificationRules.ToDto(await db.NotificationPreferences.AsNoTracking().FirstOrDefaultAsync(p => p.UserId == userId, cancellationToken));

    public async Task<NotificationSettingsDto> SaveSettingsAsync(Guid userId, NotificationSettingsDto request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);

        await CurrentUser.GetActiveAsync(db, userId, cancellationToken);
        var preference = await db.NotificationPreferences.FirstOrDefaultAsync(p => p.UserId == userId, cancellationToken);
        if (preference is null)
        {
            preference = new NotificationPreference { UserId = userId };
            db.NotificationPreferences.Add(preference);
        }

        preference.Consultation = request.Consultation;
        preference.Payment = request.Payment;
        preference.Updates = request.Updates;
        preference.Marketing = request.Marketing;
        await db.SaveChangesAsync(cancellationToken);
        return NotificationRules.ToDto(preference);
    }

    private NotificationDto ToDto(Notification n) => new(
        n.Id,
        n.Type,
        n.Category,
        n.TitleEn,
        n.TitleHi,
        n.BodyEn,
        n.BodyHi,
        PathOf(n.DataJson),
        scheduler.InZone(n.SentAt),
        n.ReadAt is { } read ? scheduler.InZone(read) : null);

    private static string? PathOf(string? dataJson)
    {
        if (dataJson is null)
        {
            return null;
        }

        var data = System.Text.Json.JsonSerializer.Deserialize<Dictionary<string, string>>(dataJson);
        return data is not null && data.TryGetValue("path", out var path) ? path : null;
    }
}
