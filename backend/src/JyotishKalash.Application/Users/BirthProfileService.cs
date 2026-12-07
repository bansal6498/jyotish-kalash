using JyotishKalash.Application.Common;
using JyotishKalash.Domain.Users;
using Microsoft.EntityFrameworkCore;

namespace JyotishKalash.Application.Users;

/// <summary>CRUD for a user's birth profiles. Max <see cref="BirthProfile.MaxPerUser"/>; exactly one is primary.</summary>
public sealed class BirthProfileService(IAppDbContext db)
{
    public async Task<IReadOnlyList<BirthProfileDto>> ListAsync(Guid userId, CancellationToken cancellationToken)
    {
        await CurrentUser.GetActiveAsync(db, userId, cancellationToken);
        var profiles = await LoadAsync(userId, cancellationToken);
        return profiles.OrderByDescending(p => p.IsPrimary).ThenBy(p => p.CreatedAt).Select(ToDto).ToList();
    }

    public async Task<BirthProfileDto> GetAsync(Guid userId, Guid id, CancellationToken cancellationToken)
    {
        await CurrentUser.GetActiveAsync(db, userId, cancellationToken);
        var profile = await db.BirthProfiles.FirstOrDefaultAsync(p => p.Id == id && p.UserId == userId, cancellationToken)
            ?? throw new NotFoundException("Birth profile");
        return ToDto(profile);
    }

    public async Task<BirthProfileDto> CreateAsync(Guid userId, BirthProfileRequest request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);

        await CurrentUser.GetActiveAsync(db, userId, cancellationToken);
        var profiles = await LoadAsync(userId, cancellationToken);
        var profile = new BirthProfile
        {
            UserId = userId,
            Label = string.Empty,
            Name = string.Empty,
            PlaceName = string.Empty,
            TimeZoneId = string.Empty,
        };
        Apply(profile, request);
        RejectDuplicate(profiles, profile);
        if (profiles.Count >= BirthProfile.MaxPerUser)
        {
            throw new ConflictException("birth_profile.limit_reached",
                $"A user can have at most {BirthProfile.MaxPerUser} birth profiles.");
        }

        db.BirthProfiles.Add(profile);
        profiles.Add(profile);

        if (request.IsPrimary)
        {
            SingleFlagRule.Choose(profiles, profile, p => p.IsPrimary, (p, v) => p.IsPrimary = v);
        }

        SingleFlagRule.EnsureOne(profiles, p => p.IsPrimary, (p, v) => p.IsPrimary = v);
        await db.SaveChangesAsync(cancellationToken);
        return ToDto(profile);
    }

    public async Task<BirthProfileDto> UpdateAsync(Guid userId, Guid id, BirthProfileRequest request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);

        await CurrentUser.GetActiveAsync(db, userId, cancellationToken);
        var profiles = await LoadAsync(userId, cancellationToken);
        var profile = profiles.FirstOrDefault(p => p.Id == id) ?? throw new NotFoundException("Birth profile");

        Apply(profile, request);
        RejectDuplicate(profiles.Where(p => p.Id != id), profile);
        if (request.IsPrimary)
        {
            SingleFlagRule.Choose(profiles, profile, p => p.IsPrimary, (p, v) => p.IsPrimary = v);
        }

        SingleFlagRule.EnsureOne(profiles, p => p.IsPrimary, (p, v) => p.IsPrimary = v);
        await db.SaveChangesAsync(cancellationToken);
        return ToDto(profile);
    }

    /// <summary>One profile per birth: saving the same person again (in any language) is refused.</summary>
    private static void RejectDuplicate(IEnumerable<BirthProfile> others, BirthProfile candidate)
    {
        var existing = others.FirstOrDefault(candidate.IsSameBirthAs);
        if (existing is not null)
        {
            throw new ConflictException("birth_profile.duplicate",
                "These birth details are already saved.", $"Existing birth profile: {existing.Id}");
        }
    }

    public async Task DeleteAsync(Guid userId, Guid id, CancellationToken cancellationToken)
    {
        await CurrentUser.GetActiveAsync(db, userId, cancellationToken);
        var profiles = await LoadAsync(userId, cancellationToken);
        var profile = profiles.FirstOrDefault(p => p.Id == id) ?? throw new NotFoundException("Birth profile");

        // Consultation bookings keep their history but lose the link to the deleted profile.
        var bookings = await db.ConsultationBookings.Where(b => b.BirthProfileId == profile.Id).ToListAsync(cancellationToken);
        bookings.ForEach(b => b.BirthProfileId = null);

        db.BirthProfiles.Remove(profile);
        profiles.Remove(profile);
        SingleFlagRule.EnsureOne(profiles, p => p.IsPrimary, (p, v) => p.IsPrimary = v);
        await db.SaveChangesAsync(cancellationToken);
    }

    private Task<List<BirthProfile>> LoadAsync(Guid userId, CancellationToken cancellationToken) =>
        db.BirthProfiles.Where(p => p.UserId == userId).OrderBy(p => p.CreatedAt).ToListAsync(cancellationToken);

    private static void Apply(BirthProfile profile, BirthProfileRequest request)
    {
        profile.Label = request.Label?.Trim() ?? string.Empty;
        profile.Name = request.Name.Trim();
        profile.Gender = request.Gender;
        profile.BirthDateLocal = request.BirthDate;
        profile.TimeUnknown = request.TimeUnknown;
        profile.BirthTimeLocal = request.TimeUnknown ? null : request.BirthTime;
        profile.PlaceName = request.PlaceName.Trim();
        profile.Latitude = request.Latitude;
        profile.Longitude = request.Longitude;
        profile.TimeZoneId = request.TimeZoneId;
    }

    public static BirthProfileDto ToDto(BirthProfile p) =>
        new(p.Id, p.Label, p.Name, p.Gender, p.BirthDateLocal, p.BirthTimeLocal, p.TimeUnknown, p.PlaceName,
            p.Latitude, p.Longitude, p.TimeZoneId, p.IsPrimary);
}
