using FluentValidation;
using JyotishKalash.Application.Auth;
using JyotishKalash.Application.Common;
using JyotishKalash.Domain.Admins;
using JyotishKalash.Domain.Astrologers;
using JyotishKalash.Domain.Auditing;
using JyotishKalash.Domain.Auth;
using Microsoft.EntityFrameworkCore;

namespace JyotishKalash.Application.Admin;

/// <summary>An admin account, as listed for the owner.</summary>
/// <param name="Id">Admin id.</param>
/// <param name="Name">Display name.</param>
/// <param name="Email">Login email.</param>
/// <param name="Role"><c>owner</c> or <c>astrologer</c>.</param>
/// <param name="AstrologerId">Linked astrologer (astrologer admins).</param>
/// <param name="IsActive">False once deactivated; inactive admins cannot sign in.</param>
/// <param name="CreatedAt">Created (UTC).</param>
/// <param name="LastLoginAt">Last sign-in (UTC).</param>
public sealed record AdminAccountDto(Guid Id, string Name, string Email, AdminRole Role, Guid? AstrologerId, bool IsActive, DateTimeOffset CreatedAt, DateTimeOffset? LastLoginAt);

/// <summary>Create an admin account.</summary>
/// <param name="Name">Display name, 2–100 characters.</param>
/// <param name="Email">Login email (unique).</param>
/// <param name="Role"><c>owner</c> or <c>astrologer</c>. Astrologer admins are linked to the astrologer.</param>
/// <param name="Password">Initial password, 12–128 characters. Share it privately; ask them to keep it safe.</param>
public sealed record CreateAdminAccountRequest(string Name, string Email, AdminRole Role, string Password);

/// <param name="Password">New password, 12–128 characters.</param>
public sealed record ResetAdminPasswordRequest(string Password);

public sealed class CreateAdminAccountRequestValidator : AbstractValidator<CreateAdminAccountRequest>
{
    public CreateAdminAccountRequestValidator()
    {
        RuleFor(x => x.Name).NotEmpty().Length(2, 100);
        RuleFor(x => x.Email).NotEmpty().EmailAddress().MaximumLength(256);
        RuleFor(x => x.Role).IsInEnum();
        RuleFor(x => x.Password).NotEmpty().Length(AdminAccountsService.MinPasswordLength, 128);
    }
}

public sealed class ResetAdminPasswordRequestValidator : AbstractValidator<ResetAdminPasswordRequest>
{
    public ResetAdminPasswordRequestValidator()
    {
        RuleFor(x => x.Password).NotEmpty().Length(AdminAccountsService.MinPasswordLength, 128);
    }
}

/// <summary>Owner-only management of admin accounts. Accounts are deactivated, never deleted (audit entries point at them).</summary>
public sealed class AdminAccountsService(IAppDbContext db, IAdminPasswordHasher passwordHasher, RefreshTokenService refreshTokens, IAuditLogger audit)
{
    public const int MinPasswordLength = 12;

    public async Task<IReadOnlyList<AdminAccountDto>> ListAsync(CancellationToken cancellationToken) =>
        await db.AdminUsers.AsNoTracking()
            .OrderByDescending(a => a.IsActive).ThenBy(a => a.Name)
            .Select(a => new AdminAccountDto(a.Id, a.Name, a.Email, a.Role, a.AstrologerId, a.IsActive, a.CreatedAt, a.LastLoginAt))
            .ToListAsync(cancellationToken);

    /// <summary>The signed-in admin; 401 once deactivated so the panel signs out.</summary>
    public async Task<AdminProfileDto> GetSelfAsync(Guid adminId, CancellationToken cancellationToken)
    {
        var admin = await db.AdminUsers.AsNoTracking().FirstOrDefaultAsync(a => a.Id == adminId, cancellationToken);
        return admin is { IsActive: true }
            ? AdminAuthService.ToDto(admin)
            : throw new UnauthorizedException("auth.admin_inactive", "This admin account is no longer active.");
    }

    public async Task<AdminAccountDto> CreateAsync(Guid ownerId, CreateAdminAccountRequest request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);

        var email = request.Email.Trim().ToLowerInvariant();
        if (await db.AdminUsers.AnyAsync(a => a.Email == email, cancellationToken))
        {
            throw new ConflictException("admin.email_taken", "An admin with this email already exists.");
        }

        Guid? astrologerId = null;
        if (request.Role == AdminRole.Astrologer)
        {
            // Phase 1 has one astrologer; astrologer admins manage it.
            astrologerId = await db.Astrologers.OrderBy(a => a.CreatedAt).Select(a => (Guid?)a.Id).FirstOrDefaultAsync(cancellationToken)
                ?? throw new NotFoundException(nameof(Astrologer));
        }

        var admin = new AdminUser { Name = request.Name.Trim(), Email = email, Role = request.Role, AstrologerId = astrologerId };
        admin.PasswordHash = passwordHasher.Hash(admin, request.Password);
        db.AdminUsers.Add(admin);
        audit.Record(ActorType.Admin, ownerId, "admin.create", nameof(AdminUser), admin.Id.ToString(), new { admin.Name, admin.Email, admin.Role });
        await db.SaveChangesAsync(cancellationToken);
        return ToDto(admin);
    }

    /// <summary>Deactivates an admin and signs them out everywhere. The owner cannot deactivate themselves.</summary>
    public async Task<AdminAccountDto> DeactivateAsync(Guid ownerId, Guid id, CancellationToken cancellationToken)
    {
        if (id == ownerId)
        {
            throw new ConflictException("admin.cannot_deactivate_self", "You cannot deactivate your own account.");
        }

        var admin = await FindAsync(id, cancellationToken);
        if (admin.IsActive)
        {
            admin.IsActive = false;
            await refreshTokens.RevokeAllAsync(TokenOwnerType.Admin, admin.Id, cancellationToken);
            audit.Record(ActorType.Admin, ownerId, "admin.deactivate", nameof(AdminUser), admin.Id.ToString());
            await db.SaveChangesAsync(cancellationToken);
        }

        return ToDto(admin);
    }

    public async Task<AdminAccountDto> ActivateAsync(Guid ownerId, Guid id, CancellationToken cancellationToken)
    {
        var admin = await FindAsync(id, cancellationToken);
        if (!admin.IsActive)
        {
            admin.IsActive = true;
            audit.Record(ActorType.Admin, ownerId, "admin.activate", nameof(AdminUser), admin.Id.ToString());
            await db.SaveChangesAsync(cancellationToken);
        }

        return ToDto(admin);
    }

    /// <summary>Sets a new password, lifts any sign-in lock and signs the admin out everywhere.</summary>
    public async Task ResetPasswordAsync(Guid ownerId, Guid id, ResetAdminPasswordRequest request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);

        var admin = await FindAsync(id, cancellationToken);
        admin.PasswordHash = passwordHasher.Hash(admin, request.Password);
        admin.ClearFailedLogins(); // a new password also lifts a sign-in lock
        await refreshTokens.RevokeAllAsync(TokenOwnerType.Admin, admin.Id, cancellationToken);
        audit.Record(ActorType.Admin, ownerId, "admin.reset_password", nameof(AdminUser), admin.Id.ToString());
        await db.SaveChangesAsync(cancellationToken);
    }

    private async Task<AdminUser> FindAsync(Guid id, CancellationToken cancellationToken) =>
        await db.AdminUsers.FirstOrDefaultAsync(a => a.Id == id, cancellationToken) ?? throw new NotFoundException("Admin");

    private static AdminAccountDto ToDto(AdminUser a) =>
        new(a.Id, a.Name, a.Email, a.Role, a.AstrologerId, a.IsActive, a.CreatedAt, a.LastLoginAt);
}
