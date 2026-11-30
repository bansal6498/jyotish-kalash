using JyotishKalash.Application.Auth;
using JyotishKalash.Domain.Admins;
using JyotishKalash.Domain.Astrologers;
using JyotishKalash.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace JyotishKalash.Infrastructure.Seeding;

/// <summary>Creates the astrologer and admin accounts from configuration. Only inserts; never overwrites.</summary>
public sealed partial class DatabaseSeeder(
    AppDbContext db,
    IAdminPasswordHasher passwordHasher,
    IOptions<SeedOptions> options,
    ILogger<DatabaseSeeder> logger)
{
    private readonly SeedOptions _options = options.Value;

    public async Task SeedAsync(CancellationToken cancellationToken)
    {
        var astrologer = await db.Astrologers.OrderBy(a => a.CreatedAt).FirstOrDefaultAsync(cancellationToken);
        if (astrologer is null)
        {
            astrologer = new Astrologer
            {
                DisplayNameEn = _options.Astrologer.DisplayNameEn,
                DisplayNameHi = _options.Astrologer.DisplayNameHi,
                Languages = [.. _options.Astrologer.Languages],
            };
            db.Astrologers.Add(astrologer);
            LogSeededAstrologer();
        }

        foreach (var seed in _options.Admins)
        {
            var email = seed.Email.Trim().ToLowerInvariant();
            if (string.IsNullOrEmpty(email))
            {
                continue;
            }

            if (await db.AdminUsers.AnyAsync(a => a.Email == email, cancellationToken))
            {
                continue;
            }

            if (seed.Password.Length < 12)
            {
                LogSkippedAdmin(seed.Role);
                continue;
            }

            var admin = new AdminUser
            {
                Name = string.IsNullOrWhiteSpace(seed.Name) ? email : seed.Name.Trim(),
                Email = email,
                Role = seed.Role,
                AstrologerId = seed.Role == AdminRole.Astrologer ? astrologer.Id : null,
            };
            admin.PasswordHash = passwordHasher.Hash(admin, seed.Password);
            db.AdminUsers.Add(admin);
            LogSeededAdmin(seed.Role);
        }

        await db.SaveChangesAsync(cancellationToken);
    }

    [LoggerMessage(Level = LogLevel.Information, Message = "Seeded astrologer")]
    private partial void LogSeededAstrologer();

    [LoggerMessage(Level = LogLevel.Information, Message = "Seeded {Role} admin account")]
    private partial void LogSeededAdmin(AdminRole role);

    [LoggerMessage(Level = LogLevel.Warning, Message = "Skipped seeding {Role} admin: password missing or shorter than 12 characters")]
    private partial void LogSkippedAdmin(AdminRole role);
}
