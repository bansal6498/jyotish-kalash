using FluentValidation;
using JyotishKalash.Application.Auth;
using JyotishKalash.Application.Common;
using JyotishKalash.Domain.Auditing;
using JyotishKalash.Domain.Auth;
using JyotishKalash.Domain.Common;
using JyotishKalash.Domain.Users;
using Microsoft.EntityFrameworkCore;

namespace JyotishKalash.Application.Admin;

/// <param name="Search">Matches phone number (digits) or name.</param>
/// <param name="Page">1-based page.</param>
/// <param name="PageSize">1–100, default 20.</param>
public sealed record AdminUserListQuery(string? Search, int Page = 1, int PageSize = 20);

/// <summary>User row in the admin list.</summary>
/// <param name="Id">User id.</param>
/// <param name="PhoneNumber">E.164 phone.</param>
/// <param name="Name">Name, if set.</param>
/// <param name="Status"><c>active</c> or <c>blocked</c>.</param>
/// <param name="CreatedAt">Sign-up time (UTC).</param>
/// <param name="LastLoginAt">Last login (UTC).</param>
public sealed record AdminUserListItem(Guid Id, string PhoneNumber, string? Name, UserStatus Status, DateTimeOffset CreatedAt, DateTimeOffset? LastLoginAt);

/// <summary>User details for admins.</summary>
/// <param name="Id">User id.</param>
/// <param name="PhoneNumber">E.164 phone.</param>
/// <param name="Name">Name.</param>
/// <param name="Email">Email.</param>
/// <param name="Gender">Gender.</param>
/// <param name="PreferredLanguage"><c>en</c> or <c>hi</c>.</param>
/// <param name="Status"><c>active</c> or <c>blocked</c>.</param>
/// <param name="CreatedAt">Sign-up time (UTC).</param>
/// <param name="LastLoginAt">Last login (UTC).</param>
/// <param name="BirthProfiles">The user's birth profiles.</param>
/// <param name="Addresses">The user's saved addresses.</param>
public sealed record AdminUserDetail(
    Guid Id,
    string PhoneNumber,
    string? Name,
    string? Email,
    Gender? Gender,
    PreferredLanguage PreferredLanguage,
    UserStatus Status,
    DateTimeOffset CreatedAt,
    DateTimeOffset? LastLoginAt,
    IReadOnlyList<Users.BirthProfileDto> BirthProfiles,
    IReadOnlyList<Users.AddressDto> Addresses);

public sealed class AdminUserListQueryValidator : AbstractValidator<AdminUserListQuery>
{
    public AdminUserListQueryValidator()
    {
        RuleFor(x => x.Search).MaximumLength(100);
        RuleFor(x => x.Page).GreaterThanOrEqualTo(1);
        RuleFor(x => x.PageSize).InclusiveBetween(1, PageRequest.MaxPageSize);
    }
}

public sealed class AdminUsersService(IAppDbContext db, RefreshTokenService refreshTokens, IAuditLogger audit)
{
    public async Task<PagedResult<AdminUserListItem>> ListAsync(AdminUserListQuery query, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(query);

        var users = db.Users.AsNoTracking();
        var search = query.Search?.Trim();
        if (!string.IsNullOrEmpty(search))
        {
            var digits = new string(search.Where(char.IsDigit).ToArray());
            users = digits.Length >= 3
                ? users.Where(u => u.PhoneNumber.Contains(digits) || (u.Name != null && u.Name.Contains(search)))
                : users.Where(u => u.Name != null && u.Name.Contains(search));
        }

        var total = await users.CountAsync(cancellationToken);
        var items = await users
            .OrderByDescending(u => u.CreatedAt)
            .Skip((query.Page - 1) * query.PageSize)
            .Take(query.PageSize)
            .Select(u => new AdminUserListItem(u.Id, u.PhoneNumber, u.Name, u.Status, u.CreatedAt, u.LastLoginAt))
            .ToListAsync(cancellationToken);

        return new PagedResult<AdminUserListItem>(items, query.Page, query.PageSize, total);
    }

    public async Task<AdminUserDetail> GetAsync(Guid id, CancellationToken cancellationToken)
    {
        var user = await db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == id, cancellationToken)
            ?? throw new NotFoundException("User");
        var profiles = await db.BirthProfiles.AsNoTracking()
            .Where(p => p.UserId == id)
            .OrderByDescending(p => p.IsPrimary).ThenBy(p => p.CreatedAt)
            .ToListAsync(cancellationToken);
        var addresses = await db.Addresses.AsNoTracking()
            .Where(a => a.UserId == id)
            .OrderByDescending(a => a.IsDefault).ThenBy(a => a.CreatedAt)
            .ToListAsync(cancellationToken);

        return new AdminUserDetail(user.Id, user.PhoneNumber, user.Name, user.Email, user.Gender, user.PreferredLanguage,
            user.Status, user.CreatedAt, user.LastLoginAt, profiles.Select(Users.BirthProfileService.ToDto).ToList(),
            addresses.Select(Users.AddressService.ToDto).ToList());
    }

    /// <summary>Blocks a user and signs them out everywhere (all refresh tokens revoked).</summary>
    public async Task BlockAsync(Guid adminId, Guid userId, CancellationToken cancellationToken)
    {
        var user = await db.Users.FirstOrDefaultAsync(u => u.Id == userId, cancellationToken) ?? throw new NotFoundException("User");
        if (user.Status == UserStatus.Blocked)
        {
            return;
        }

        user.Status = UserStatus.Blocked;
        await refreshTokens.RevokeAllAsync(TokenOwnerType.User, user.Id, cancellationToken);
        audit.Record(ActorType.Admin, adminId, "user.block", nameof(User), user.Id.ToString());
        await db.SaveChangesAsync(cancellationToken);
    }

    public async Task UnblockAsync(Guid adminId, Guid userId, CancellationToken cancellationToken)
    {
        var user = await db.Users.FirstOrDefaultAsync(u => u.Id == userId, cancellationToken) ?? throw new NotFoundException("User");
        if (user.Status == UserStatus.Active)
        {
            return;
        }

        user.Status = UserStatus.Active;
        audit.Record(ActorType.Admin, adminId, "user.unblock", nameof(User), user.Id.ToString());
        await db.SaveChangesAsync(cancellationToken);
    }
}
