using System.Text.Json;
using JyotishKalash.Application.Common;
using JyotishKalash.Domain.Common;
using JyotishKalash.Domain.Notifications;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace JyotishKalash.Application.Notifications;

/// <inheritdoc />
public sealed partial class NotificationService(IAppDbContext db, IPushSender push, TimeProvider timeProvider, ILogger<NotificationService> logger) : INotificationService
{
    private const int ChunkSize = 500;

    public async Task<NotifyOutcome> NotifyAsync(NotifyRequest request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);

        var userId = request.UserId;
        if (!await db.Users.AsNoTracking().AnyAsync(u => u.Id == userId, cancellationToken))
        {
            return new NotifyOutcome(false, 0, NotifySkipReason.UserNotFound);
        }

        var preference = await db.NotificationPreferences.AsNoTracking().FirstOrDefaultAsync(p => p.UserId == userId, cancellationToken);
        if (!NotificationRules.IsEnabled(preference, request.Template.Category))
        {
            return new NotifyOutcome(false, 0, NotifySkipReason.OptedOut);
        }

        var key = request.DedupeKey;
        if (key is not null && await db.Notifications.AsNoTracking().AnyAsync(n => n.UserId == userId && n.DedupeKey == key, cancellationToken))
        {
            return new NotifyOutcome(false, 0, NotifySkipReason.Duplicate);
        }

        var row = CreateRow(userId, request.Template, key);
        db.Notifications.Add(row);
        try
        {
            await db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException) when (key is not null)
        {
            // The unique (UserId, DedupeKey) index: another API instance stored it a moment earlier.
            db.ClearChangeTracker();
            if (await db.Notifications.AsNoTracking().AnyAsync(n => n.UserId == userId && n.DedupeKey == key, cancellationToken))
            {
                return new NotifyOutcome(false, 0, NotifySkipReason.Duplicate);
            }

            throw;
        }

        return new NotifyOutcome(true, await PushAsync([row], cancellationToken), NotifySkipReason.None);
    }

    public async Task<BulkNotifyOutcome> NotifyManyAsync(IReadOnlyCollection<Guid> userIds, NotifyTemplate content, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(userIds);
        ArgumentNullException.ThrowIfNull(content);
        var template = content;

        var recipients = 0;
        var pushes = 0;
        foreach (var chunk in userIds.Distinct().Chunk(ChunkSize))
        {
            var ids = chunk.ToList();
            var preferences = await db.NotificationPreferences.AsNoTracking()
                .Where(p => ids.Contains(p.UserId))
                .ToDictionaryAsync(p => p.UserId, cancellationToken);
            var rows = ids
                .Where(id => NotificationRules.IsEnabled(preferences.GetValueOrDefault(id), template.Category))
                .Select(id => CreateRow(id, template, null))
                .ToList();
            if (rows.Count == 0)
            {
                continue;
            }

            db.Notifications.AddRange(rows);
            await db.SaveChangesAsync(cancellationToken);
            recipients += rows.Count;
            pushes += await PushAsync(rows, cancellationToken);
            db.ClearChangeTracker(); // keeps memory flat for a large audience
        }

        return new BulkNotifyOutcome(recipients, pushes);
    }

    private Notification CreateRow(Guid userId, NotifyTemplate template, string? dedupeKey) => new()
    {
        UserId = userId,
        Type = template.Type,
        Category = template.Category,
        TitleEn = NotificationTemplates.Truncate(template.Content.TitleEn, 100),
        TitleHi = NotificationTemplates.Truncate(template.Content.TitleHi, 200),
        BodyEn = NotificationTemplates.Truncate(template.Content.BodyEn, 500),
        BodyHi = NotificationTemplates.Truncate(template.Content.BodyHi, 1000),
        DataJson = template.Data is { Count: > 0 } ? JsonSerializer.Serialize(template.Data) : null,
        DedupeKey = dedupeKey,
        AnnouncementId = template.AnnouncementId,
        SentAt = timeProvider.GetUtcNow(),
    };

    /// <summary>Pushes the stored notifications to every device of their users. Returns how many pushes Firebase accepted.</summary>
    private async Task<int> PushAsync(IReadOnlyList<Notification> rows, CancellationToken cancellationToken)
    {
        if (!push.IsConfigured)
        {
            return 0;
        }

        try
        {
            var userIds = rows.Select(r => r.UserId).Distinct().ToList();
            var tokens = await db.DeviceTokens.Where(t => userIds.Contains(t.UserId)).ToListAsync(cancellationToken);
            if (tokens.Count == 0)
            {
                return 0;
            }

            var tokensByUser = tokens.ToLookup(t => t.UserId);
            var messages = new List<PushMessage>();
            var targets = new List<DeviceToken>();
            foreach (var row in rows)
            {
                var data = DataFor(row);
                foreach (var token in tokensByUser[row.UserId])
                {
                    var hindi = token.Language == PreferredLanguage.Hi;
                    messages.Add(new PushMessage(token.Token, hindi ? row.TitleHi : row.TitleEn, hindi ? row.BodyHi : row.BodyEn, data));
                    targets.Add(token);
                }
            }

            var outcomes = await push.SendAsync(messages, cancellationToken);
            var invalid = targets.Where((_, i) => outcomes[i] == PushOutcome.InvalidToken).Distinct().ToList();
            if (invalid.Count > 0)
            {
                db.DeviceTokens.RemoveRange(invalid);
                await db.SaveChangesAsync(cancellationToken);
                LogInvalidTokensRemoved(invalid.Count);
            }

            return outcomes.Count(o => o == PushOutcome.Sent);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            // The notification is stored; a push problem must never fail the booking or payment that caused it.
            LogPushFailed(ex);
            return 0;
        }
    }

    private static Dictionary<string, string> DataFor(Notification row)
    {
        var data = row.DataJson is null
            ? []
            : JsonSerializer.Deserialize<Dictionary<string, string>>(row.DataJson) ?? [];
        data["type"] = char.ToLowerInvariant(row.Type.ToString()[0]) + row.Type.ToString()[1..];
        data["notificationId"] = row.Id.ToString();
        return data;
    }

    [LoggerMessage(Level = LogLevel.Information, Message = "Removed {Count} invalid device token(s)")]
    private partial void LogInvalidTokensRemoved(int count);

    [LoggerMessage(Level = LogLevel.Warning, Message = "Sending push notifications failed")]
    private partial void LogPushFailed(Exception exception);
}
