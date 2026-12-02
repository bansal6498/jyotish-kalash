using FluentValidation;
using JyotishKalash.Application.Common;
using JyotishKalash.Application.Uploads;
using JyotishKalash.Domain.Astrologers;
using JyotishKalash.Domain.Auditing;
using Microsoft.EntityFrameworkCore;

namespace JyotishKalash.Application.Astrologers;

/// <summary>The astrologer's public profile.</summary>
/// <param name="Id">Astrologer id.</param>
/// <param name="DisplayNameEn">Name (English).</param>
/// <param name="DisplayNameHi">Name (Hindi).</param>
/// <param name="BioEn">Bio (English).</param>
/// <param name="BioHi">Bio (Hindi).</param>
/// <param name="PhotoUrl">Photo URL from <c>POST /admin/uploads</c>.</param>
/// <param name="Languages">Consultation languages as ISO 639-1 codes.</param>
/// <param name="IsActive">Shown in the app.</param>
public sealed record AstrologerDto(
    Guid Id,
    string DisplayNameEn,
    string DisplayNameHi,
    string? BioEn,
    string? BioHi,
    string? PhotoUrl,
    IReadOnlyList<string> Languages,
    bool IsActive);

/// <summary>Replace the astrologer's profile.</summary>
/// <param name="DisplayNameEn">Name (English), 2–100 characters.</param>
/// <param name="DisplayNameHi">Name (Hindi), 2–100 characters.</param>
/// <param name="BioEn">Bio (English), up to 4000 characters.</param>
/// <param name="BioHi">Bio (Hindi), up to 4000 characters.</param>
/// <param name="PhotoUrl">URL returned by <c>POST /admin/uploads</c>, or null to remove the photo.</param>
/// <param name="Languages">1–10 consultation languages (ISO 639-1, e.g. hi, en).</param>
public sealed record UpdateAstrologerRequest(
    string DisplayNameEn,
    string DisplayNameHi,
    string? BioEn,
    string? BioHi,
    string? PhotoUrl,
    IReadOnlyList<string> Languages);

public sealed class UpdateAstrologerRequestValidator : AbstractValidator<UpdateAstrologerRequest>
{
    /// <summary>Languages an astrologer can consult in (ISO 639-1).</summary>
    public static readonly IReadOnlySet<string> KnownLanguages = new HashSet<string>(StringComparer.Ordinal)
    {
        "hi", "en", "bn", "gu", "kn", "ml", "mr", "or", "pa", "sa", "ta", "te", "ur",
    };

    public UpdateAstrologerRequestValidator(IFileStorage storage)
    {
        RuleFor(x => x.DisplayNameEn).NotEmpty().Length(2, 100);
        RuleFor(x => x.DisplayNameHi).NotEmpty().Length(2, 100);
        RuleFor(x => x.BioEn).MaximumLength(4000);
        RuleFor(x => x.BioHi).MaximumLength(4000);
        RuleFor(x => x.PhotoUrl).MaximumLength(500)
            .Must(url => url is null || storage.IsOwnUrl(url)).WithMessage("Upload the photo with POST /admin/uploads.");
        RuleFor(x => x.Languages).NotNull().Must(l => l is { Count: >= 1 and <= 10 }).WithMessage("Choose 1 to 10 languages.");
        RuleForEach(x => x.Languages).Must(KnownLanguages.Contains).WithMessage("Unknown language code.");
    }
}

/// <summary>Admin view of the astrologer profile. Astrologer admins edit their own; the owner edits the (single) astrologer.</summary>
public sealed class AdminAstrologerService(IAppDbContext db, IAuditLogger audit)
{
    public async Task<AstrologerDto> GetAsync(Guid? astrologerId, CancellationToken cancellationToken) =>
        ToDto(await FindAsync(db.Astrologers.AsNoTracking(), astrologerId, cancellationToken));

    public async Task<AstrologerDto> UpdateAsync(Guid adminId, Guid? astrologerId, UpdateAstrologerRequest request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);

        var astrologer = await FindAsync(db.Astrologers, astrologerId, cancellationToken);
        var before = ToDto(astrologer);

        astrologer.DisplayNameEn = request.DisplayNameEn.Trim();
        astrologer.DisplayNameHi = request.DisplayNameHi.Trim();
        astrologer.BioEn = string.IsNullOrWhiteSpace(request.BioEn) ? null : request.BioEn.Trim();
        astrologer.BioHi = string.IsNullOrWhiteSpace(request.BioHi) ? null : request.BioHi.Trim();
        astrologer.PhotoUrl = string.IsNullOrWhiteSpace(request.PhotoUrl) ? null : request.PhotoUrl.Trim();
        astrologer.Languages = [.. request.Languages.Distinct(StringComparer.Ordinal)];

        var after = ToDto(astrologer);
        audit.Record(ActorType.Admin, adminId, "astrologer.update", nameof(Astrologer), astrologer.Id.ToString(), new { before, after });
        await db.SaveChangesAsync(cancellationToken);
        return after;
    }

    /// <summary>The astrologer linked to the admin, or (for the owner, who has none) the first astrologer.</summary>
    private static async Task<Astrologer> FindAsync(IQueryable<Astrologer> astrologers, Guid? astrologerId, CancellationToken cancellationToken)
    {
        var query = astrologerId is { } id ? astrologers.Where(a => a.Id == id) : astrologers.OrderBy(a => a.CreatedAt);
        return await query.FirstOrDefaultAsync(cancellationToken) ?? throw new NotFoundException("Astrologer");
    }

    private static AstrologerDto ToDto(Astrologer a) =>
        new(a.Id, a.DisplayNameEn, a.DisplayNameHi, a.BioEn, a.BioHi, a.PhotoUrl, [.. a.Languages], a.IsActive);
}
