using FluentValidation;
using JyotishKalash.Application.Common;
using JyotishKalash.Domain.Auditing;
using Microsoft.EntityFrameworkCore;

namespace JyotishKalash.Application.Admin;

/// <summary>Audit log filters. All are optional.</summary>
/// <param name="Action">Exact action, e.g. <c>user.block</c>.</param>
/// <param name="EntityType">Exact entity type, e.g. <c>User</c>.</param>
/// <param name="EntityId">Exact entity id.</param>
/// <param name="ActorId">Admin or user who acted.</param>
/// <param name="From">Entries at or after this time (UTC).</param>
/// <param name="To">Entries before this time (UTC).</param>
/// <param name="Page">1-based page.</param>
/// <param name="PageSize">1–100, default 50.</param>
public sealed record AuditLogQuery(
    string? Action,
    string? EntityType,
    string? EntityId,
    Guid? ActorId,
    DateTimeOffset? From,
    DateTimeOffset? To,
    int Page = 1,
    int PageSize = 50);

/// <summary>One audit entry.</summary>
/// <param name="Id">Entry id.</param>
/// <param name="CreatedAt">When (UTC).</param>
/// <param name="ActorType"><c>user</c>, <c>admin</c> or <c>system</c>.</param>
/// <param name="ActorId">Who acted.</param>
/// <param name="ActorName">Admin name, when the actor is an admin.</param>
/// <param name="Action">What happened, e.g. <c>settings.update</c>.</param>
/// <param name="EntityType">Kind of thing changed.</param>
/// <param name="EntityId">Id of the thing changed.</param>
/// <param name="DataJson">Extra details (JSON), e.g. before/after values.</param>
public sealed record AuditLogItem(
    long Id,
    DateTimeOffset CreatedAt,
    ActorType ActorType,
    Guid? ActorId,
    string? ActorName,
    string Action,
    string EntityType,
    string? EntityId,
    string? DataJson);

/// <summary>Values present in the log, for filter dropdowns.</summary>
/// <param name="Actions">Distinct actions.</param>
/// <param name="EntityTypes">Distinct entity types.</param>
public sealed record AuditLogFilters(IReadOnlyList<string> Actions, IReadOnlyList<string> EntityTypes);

public sealed class AuditLogQueryValidator : AbstractValidator<AuditLogQuery>
{
    public AuditLogQueryValidator()
    {
        RuleFor(x => x.Action).MaximumLength(100);
        RuleFor(x => x.EntityType).MaximumLength(100);
        RuleFor(x => x.EntityId).MaximumLength(100);
        RuleFor(x => x.To).GreaterThan(x => x.From).When(x => x.From is not null && x.To is not null);
        RuleFor(x => x.Page).GreaterThanOrEqualTo(1);
        RuleFor(x => x.PageSize).InclusiveBetween(1, PageRequest.MaxPageSize);
    }
}

public sealed class AuditLogService(IAppDbContext db)
{
    public async Task<PagedResult<AuditLogItem>> ListAsync(AuditLogQuery query, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(query);

        var logs = db.AuditLogs.AsNoTracking();
        if (!string.IsNullOrWhiteSpace(query.Action))
        {
            logs = logs.Where(l => l.Action == query.Action.Trim());
        }

        if (!string.IsNullOrWhiteSpace(query.EntityType))
        {
            logs = logs.Where(l => l.EntityType == query.EntityType.Trim());
        }

        if (!string.IsNullOrWhiteSpace(query.EntityId))
        {
            logs = logs.Where(l => l.EntityId == query.EntityId.Trim());
        }

        if (query.ActorId is { } actorId)
        {
            logs = logs.Where(l => l.ActorId == actorId);
        }

        if (query.From is { } from)
        {
            logs = logs.Where(l => l.CreatedAt >= from);
        }

        if (query.To is { } to)
        {
            logs = logs.Where(l => l.CreatedAt < to);
        }

        var total = await logs.CountAsync(cancellationToken);
        var items = await logs
            .OrderByDescending(l => l.Id)
            .Skip((query.Page - 1) * query.PageSize)
            .Take(query.PageSize)
            .Select(l => new AuditLogItem(
                l.Id,
                l.CreatedAt,
                l.ActorType,
                l.ActorId,
                l.ActorType == ActorType.Admin ? db.AdminUsers.Where(a => a.Id == l.ActorId).Select(a => a.Name).FirstOrDefault() : null,
                l.Action,
                l.EntityType,
                l.EntityId,
                l.DataJson))
            .ToListAsync(cancellationToken);

        return new PagedResult<AuditLogItem>(items, query.Page, query.PageSize, total);
    }

    public async Task<AuditLogFilters> GetFiltersAsync(CancellationToken cancellationToken)
    {
        var actions = await db.AuditLogs.Select(l => l.Action).Distinct().OrderBy(a => a).ToListAsync(cancellationToken);
        var entityTypes = await db.AuditLogs.Select(l => l.EntityType).Distinct().OrderBy(e => e).ToListAsync(cancellationToken);
        return new AuditLogFilters(actions, entityTypes);
    }
}
