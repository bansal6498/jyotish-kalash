using JyotishKalash.Application.Common;
using JyotishKalash.Application.Consultations;
using JyotishKalash.Domain.Auditing;
using JyotishKalash.Domain.Notifications;
using JyotishKalash.Domain.Users;
using Microsoft.EntityFrameworkCore;

namespace JyotishKalash.Application.Notifications;

/// <summary>Owner announcements: a push and an inbox entry for every active user in the audience who has the category on.</summary>
public sealed class AnnouncementService(IAppDbContext db, INotificationService notifications, IAuditLogger audit, ConsultationScheduler scheduler)
{
    /// <summary>How many users and phones an announcement would reach. Nothing is sent.</summary>
    public async Task<AnnouncementPreviewDto> PreviewAsync(AnnouncementRequest request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);

        var audience = Audience(request);
        var recipients = WithCategoryOn(audience, request.Category);
        var matching = await audience.CountAsync(cancellationToken);
        var count = await recipients.CountAsync(cancellationToken);
        var devices = await db.DeviceTokens.AsNoTracking().CountAsync(d => recipients.Any(u => u.Id == d.UserId), cancellationToken);
        return new AnnouncementPreviewDto(matching, count, matching - count, devices);
    }

    public async Task<AnnouncementDto> SendAsync(Guid adminId, AnnouncementRequest request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);

        var announcement = new Announcement
        {
            TitleEn = request.TitleEn.Trim(),
            TitleHi = request.TitleHi.Trim(),
            BodyEn = request.BodyEn.Trim(),
            BodyHi = request.BodyHi.Trim(),
            Audience = request.Audience,
            Language = request.Audience == AnnouncementAudience.Language ? request.Language : null,
            Category = request.Category,
            SentByAdminId = adminId,
            SentAt = scheduler.Now,
        };
        db.Announcements.Add(announcement);
        audit.Record(ActorType.Admin, adminId, "announcement.send", nameof(Announcement), announcement.Id.ToString(),
            new { announcement.Audience, announcement.Language, announcement.Category, announcement.TitleEn });
        await db.SaveChangesAsync(cancellationToken);

        var id = announcement.Id;
        var recipientIds = await WithCategoryOn(Audience(request), request.Category).Select(u => u.Id).ToListAsync(cancellationToken);
        var template = NotificationTemplates.Announcement(
            id, request.Category, new NotificationContent(announcement.TitleEn, announcement.TitleHi, announcement.BodyEn, announcement.BodyHi));
        var outcome = await notifications.NotifyManyAsync(recipientIds, template, cancellationToken);

        // The send cleared the change tracker; read the announcement again to record the result.
        var stored = await db.Announcements.FirstAsync(a => a.Id == id, cancellationToken);
        stored.RecipientCount = outcome.Recipients;
        stored.PushCount = outcome.PushesSent;
        await db.SaveChangesAsync(cancellationToken);
        return (await ToDtosAsync([stored], cancellationToken))[0];
    }

    public async Task<PagedResult<AnnouncementDto>> ListAsync(AnnouncementsQuery query, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(query);

        var all = db.Announcements.AsNoTracking();
        var total = await all.CountAsync(cancellationToken);
        var page = await all.OrderByDescending(a => a.SentAt).ThenByDescending(a => a.Id)
            .Skip((query.Page - 1) * query.PageSize).Take(query.PageSize)
            .ToListAsync(cancellationToken);
        return new PagedResult<AnnouncementDto>(await ToDtosAsync(page, cancellationToken), query.Page, query.PageSize, total);
    }

    /// <summary>Active (not blocked, not deleted) users in the audience.</summary>
    private IQueryable<User> Audience(AnnouncementRequest request)
    {
        var users = db.Users.AsNoTracking().Where(u => u.Status == UserStatus.Active);
        if (request.Audience == AnnouncementAudience.Language && request.Language is { } language)
        {
            users = users.Where(u => u.PreferredLanguage == language);
        }

        return users;
    }

    /// <summary>Leaves out users who switched the category off. Marketing needs an explicit opt-in.</summary>
    private IQueryable<User> WithCategoryOn(IQueryable<User> users, NotificationCategory category)
    {
        var preferences = db.NotificationPreferences.AsNoTracking();
        return category == NotificationCategory.Marketing
            ? users.Where(u => preferences.Any(p => p.UserId == u.Id && p.Marketing))
            : users.Where(u => !preferences.Any(p => p.UserId == u.Id && !p.Updates));
    }

    private async Task<IReadOnlyList<AnnouncementDto>> ToDtosAsync(List<Announcement> announcements, CancellationToken cancellationToken)
    {
        var adminIds = announcements.Select(a => a.SentByAdminId).Distinct().ToList();
        var names = await db.AdminUsers.AsNoTracking().Where(a => adminIds.Contains(a.Id)).ToDictionaryAsync(a => a.Id, a => a.Name, cancellationToken);
        return announcements.Select(a => new AnnouncementDto(
            a.Id, a.TitleEn, a.TitleHi, a.BodyEn, a.BodyHi, a.Audience, a.Language, a.Category,
            names.GetValueOrDefault(a.SentByAdminId), scheduler.InZone(a.SentAt), a.RecipientCount, a.PushCount)).ToList();
    }
}
