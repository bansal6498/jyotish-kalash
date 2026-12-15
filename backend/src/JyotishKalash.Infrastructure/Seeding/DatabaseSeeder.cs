using JyotishKalash.Application.Auth;
using JyotishKalash.Domain.Admins;
using JyotishKalash.Domain.Astrologers;
using JyotishKalash.Domain.Consultations;
using JyotishKalash.Domain.Poojas;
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

        await SeedConsultationsAsync(astrologer.Id, cancellationToken);
        await SeedPoojasAsync(astrologer.Id, cancellationToken);
        await db.SaveChangesAsync(cancellationToken);
    }

    /// <summary>
    /// First-run consultation setup agreed with the astrologer (2026-12-06): 30-minute audio and video sessions at
    /// ₹2,100, every day 10:00–19:00 IST, default booking rules. Runs only while the astrologer has no booking settings,
    /// so admin changes are never overwritten.
    /// </summary>
    private async Task SeedConsultationsAsync(Guid astrologerId, CancellationToken cancellationToken)
    {
        if (await db.BookingSettings.AnyAsync(s => s.AstrologerId == astrologerId, cancellationToken))
        {
            return;
        }

        db.BookingSettings.Add(new BookingSettings { AstrologerId = astrologerId });

        if (!await db.ConsultationTypes.IgnoreQueryFilters().AnyAsync(t => t.AstrologerId == astrologerId, cancellationToken))
        {
            db.ConsultationTypes.AddRange(
                new ConsultationType
                {
                    AstrologerId = astrologerId,
                    NameEn = "Audio consultation",
                    NameHi = "ऑडियो परामर्श",
                    DurationMinutes = 30,
                    Mode = ConsultationMode.Audio,
                    PricePaise = 2100_00,
                    SortOrder = 10,
                },
                new ConsultationType
                {
                    AstrologerId = astrologerId,
                    NameEn = "Video consultation",
                    NameHi = "वीडियो परामर्श",
                    DurationMinutes = 30,
                    Mode = ConsultationMode.Video,
                    PricePaise = 2100_00,
                    SortOrder = 20,
                });
        }

        if (!await db.AvailabilityRules.AnyAsync(r => r.AstrologerId == astrologerId, cancellationToken))
        {
            db.AvailabilityRules.AddRange(Enum.GetValues<DayOfWeek>().Select(day => new AvailabilityRule
            {
                AstrologerId = astrologerId,
                DayOfWeek = day,
                StartTime = new TimeOnly(10, 0),
                EndTime = new TimeOnly(19, 0),
            }));
        }

        LogSeededConsultations();
    }

    /// <summary>
    /// Three PLACEHOLDER poojas with one placeholder place each, so the screens can be tried (agreed 2026-12-15). Names are
    /// real pooja names; prices, text and places must be replaced in admin before go-live. Pay in full, 20% cancellation
    /// fee. Runs only while the astrologer has no poojas; poojas are never deleted (only hidden), so it runs once.
    /// </summary>
    private async Task SeedPoojasAsync(Guid astrologerId, CancellationToken cancellationToken)
    {
        if (await db.Poojas.AnyAsync(p => p.AstrologerId == astrologerId, cancellationToken))
        {
            return;
        }

        (string En, string Hi, long PricePaise)[] placeholders =
        [
            ("Rudrabhishek", "रुद्राभिषेक", 2100_00),
            ("Navgraha Shanti", "नवग्रह शांति", 3100_00),
            ("Maha Mrityunjaya Jaap", "महामृत्युंजय जाप", 5100_00),
        ];
        db.Poojas.AddRange(placeholders.Select((p, index) => new Pooja
        {
            AstrologerId = astrologerId,
            NameEn = p.En,
            NameHi = p.Hi,
            DescriptionEn = "Placeholder description. Replace it in admin.",
            DescriptionHi = "नमूना विवरण। इसे एडमिन में बदलें।",
            PricePaise = p.PricePaise,
            SortOrder = index,
            Places = { new PoojaPlace { NameEn = "Placeholder place (edit in admin)", NameHi = "नमूना स्थान (एडमिन में बदलें)" } },
        }));
        LogSeededPoojas();
    }

    [LoggerMessage(Level = LogLevel.Information, Message = "Seeded placeholder poojas")]
    private partial void LogSeededPoojas();

    [LoggerMessage(Level = LogLevel.Information, Message = "Seeded consultation types, hours and booking rules")]
    private partial void LogSeededConsultations();

    [LoggerMessage(Level = LogLevel.Information, Message = "Seeded astrologer")]
    private partial void LogSeededAstrologer();

    [LoggerMessage(Level = LogLevel.Information, Message = "Seeded {Role} admin account")]
    private partial void LogSeededAdmin(AdminRole role);

    [LoggerMessage(Level = LogLevel.Warning, Message = "Skipped seeding {Role} admin: password missing or shorter than 12 characters")]
    private partial void LogSkippedAdmin(AdminRole role);
}
