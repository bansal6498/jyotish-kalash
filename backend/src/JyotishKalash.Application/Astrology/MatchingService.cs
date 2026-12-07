using FluentValidation;
using JyotishKalash.Application.Common;
using JyotishKalash.Application.Users;
using JyotishKalash.Domain.Astrology;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace JyotishKalash.Application.Astrology;

/// <summary>One side of a match: a saved birth profile or birth details typed in.</summary>
/// <param name="BirthProfileId">One of my birth profiles.</param>
/// <param name="Details">Birth details of someone not saved.</param>
public sealed record MatchPartyRequest(Guid? BirthProfileId, BirthDetailsRequest? Details);

/// <summary>Kundli matching request.</summary>
/// <param name="Boy">Boy (groom).</param>
/// <param name="Girl">Girl (bride).</param>
public sealed record MatchRequest(MatchPartyRequest Boy, MatchPartyRequest Girl);

public sealed class MatchPartyRequestValidator : AbstractValidator<MatchPartyRequest>
{
    public MatchPartyRequestValidator(TimeProvider timeProvider)
    {
        RuleFor(x => x).Must(x => x.BirthProfileId.HasValue ^ x.Details is not null)
            .WithName("birthProfileId").WithMessage("Give either birthProfileId or details.");
        RuleFor(x => x.Details!).SetValidator(new BirthDetailsRequestValidator(timeProvider)).When(x => x.Details is not null);
    }
}

public sealed class MatchRequestValidator : AbstractValidator<MatchRequest>
{
    public MatchRequestValidator(TimeProvider timeProvider)
    {
        RuleFor(x => x.Boy).NotNull().SetValidator(new MatchPartyRequestValidator(timeProvider));
        RuleFor(x => x.Girl).NotNull().SetValidator(new MatchPartyRequestValidator(timeProvider));
    }
}

/// <summary>A saved match in my history.</summary>
/// <param name="Id">Match id.</param>
/// <param name="BoyName">Boy's name.</param>
/// <param name="GirlName">Girl's name.</param>
/// <param name="Total">Points of 36.</param>
/// <param name="Verdict">Verdict.</param>
/// <param name="CreatedAt">When it was made.</param>
public sealed record MatchListItem(Guid Id, string BoyName, string GirlName, double Total, MatchVerdict Verdict, DateTimeOffset CreatedAt);

/// <summary>A saved match with the full result.</summary>
/// <param name="Id">Match id.</param>
/// <param name="Boy">Boy's birth details.</param>
/// <param name="Girl">Girl's birth details.</param>
/// <param name="Result">Ashtakoota result.</param>
/// <param name="Provider">Provider used.</param>
/// <param name="Settings">Settings used.</param>
/// <param name="CreatedAt">When it was made.</param>
public sealed record MatchReportDto(
    Guid Id,
    BirthInput Boy,
    BirthInput Girl,
    MatchResult Result,
    string Provider,
    AstrologySettings Settings,
    DateTimeOffset CreatedAt);

public sealed partial class MatchingService(IAppDbContext db, IAstrologyProvider provider, ILogger<MatchingService> logger)
{
    /// <summary>Most matches a user keeps; the oldest are removed beyond this.</summary>
    public const int MaxHistory = 50;

    public async Task<MatchReportDto> CreateAsync(Guid userId, MatchRequest request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);
        await CurrentUser.GetActiveAsync(db, userId, cancellationToken);

        var report = new MatchReport
        {
            UserId = userId,
            BoyName = "",
            GirlName = "",
            BoyInputJson = "",
            GirlInputJson = "",
            Provider = "",
            SettingsJson = "",
            ResultJson = "",
            RawJson = "",
        };
        await CalculateAsync(userId, request, report, cancellationToken);
        db.MatchReports.Add(report);

        var old = await db.MatchReports.Where(m => m.UserId == userId)
            .OrderByDescending(m => m.CreatedAt).Skip(MaxHistory - 1).ToListAsync(cancellationToken);
        db.MatchReports.RemoveRange(old);

        await db.SaveChangesAsync(cancellationToken);
        return ToDto(report);
    }

    /// <summary>
    /// A match for guests (no account) from typed-in details. Calculated, never stored; the result has an
    /// empty id. A saved-profile id on either side is not found (there is no user to own it).
    /// </summary>
    public async Task<MatchReportDto> PreviewAsync(MatchRequest request, DateTimeOffset now, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);

        var report = new MatchReport
        {
            UserId = Guid.Empty,
            BoyName = "",
            GirlName = "",
            BoyInputJson = "",
            GirlInputJson = "",
            Provider = "",
            SettingsJson = "",
            ResultJson = "",
            RawJson = "",
        };
        await CalculateAsync(Guid.Empty, request, report, cancellationToken);
        return ToDto(report) with { Id = Guid.Empty, CreatedAt = now };
    }

    /// <summary>Recalculates one of my matches with changed birth details; it keeps its id and place in the history.</summary>
    public async Task<MatchReportDto> UpdateAsync(Guid userId, Guid id, MatchRequest request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);
        await CurrentUser.GetActiveAsync(db, userId, cancellationToken);
        var report = await db.MatchReports.FirstOrDefaultAsync(m => m.Id == id && m.UserId == userId, cancellationToken)
            ?? throw new NotFoundException("Match");

        await CalculateAsync(userId, request, report, cancellationToken);
        await db.SaveChangesAsync(cancellationToken);
        return ToDto(report);
    }

    private async Task CalculateAsync(Guid userId, MatchRequest request, MatchReport report, CancellationToken cancellationToken)
    {
        var boy = await ResolveAsync(userId, request.Boy, cancellationToken);
        var girl = await ResolveAsync(userId, request.Girl, cancellationToken);

        ProviderResult<MatchResult> result;
        try
        {
            result = await provider.GetMatchAsync(boy, girl, cancellationToken);
        }
        catch (AstrologyProviderException ex)
        {
            LogProviderFailed(ex, provider.Name);
            throw new AstrologyUnavailableException();
        }

        report.BoyName = boy.Name;
        report.GirlName = girl.Name;
        report.BoyInputJson = AstroJson.Serialize(boy);
        report.GirlInputJson = AstroJson.Serialize(girl);
        report.TotalPoints = result.Result.Total;
        report.Provider = provider.Name;
        report.SettingsJson = AstroJson.Serialize(result.Settings);
        report.ResultJson = AstroJson.Serialize(result.Result);
        report.RawJson = result.RawJson;
    }

    public async Task<PagedResult<MatchListItem>> ListAsync(Guid userId, PageRequest page, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(page);
        await CurrentUser.GetActiveAsync(db, userId, cancellationToken);

        var query = db.MatchReports.AsNoTracking().Where(m => m.UserId == userId);
        var total = await query.CountAsync(cancellationToken);
        var rows = await query.OrderByDescending(m => m.CreatedAt)
            .Skip((page.Page - 1) * page.PageSize).Take(page.PageSize)
            .Select(m => new { m.Id, m.BoyName, m.GirlName, m.TotalPoints, m.CreatedAt })
            .ToListAsync(cancellationToken);
        var items = rows.Select(m => new MatchListItem(m.Id, m.BoyName, m.GirlName, m.TotalPoints, GunaMilan.VerdictFor(m.TotalPoints), m.CreatedAt)).ToList();
        return new PagedResult<MatchListItem>(items, page.Page, page.PageSize, total);
    }

    public async Task<MatchReportDto> GetAsync(Guid userId, Guid id, CancellationToken cancellationToken)
    {
        await CurrentUser.GetActiveAsync(db, userId, cancellationToken);
        var report = await db.MatchReports.AsNoTracking().FirstOrDefaultAsync(m => m.Id == id && m.UserId == userId, cancellationToken)
            ?? throw new NotFoundException("Match");
        return ToDto(report);
    }

    public async Task DeleteAsync(Guid userId, Guid id, CancellationToken cancellationToken)
    {
        await CurrentUser.GetActiveAsync(db, userId, cancellationToken);
        var report = await db.MatchReports.FirstOrDefaultAsync(m => m.Id == id && m.UserId == userId, cancellationToken)
            ?? throw new NotFoundException("Match");
        db.MatchReports.Remove(report);
        await db.SaveChangesAsync(cancellationToken);
    }

    private async Task<BirthInput> ResolveAsync(Guid userId, MatchPartyRequest party, CancellationToken cancellationToken)
    {
        if (party.Details is { } details)
        {
            return details.ToInput();
        }

        var profile = await db.BirthProfiles.AsNoTracking()
            .FirstOrDefaultAsync(p => p.Id == party.BirthProfileId && p.UserId == userId, cancellationToken)
            ?? throw new NotFoundException("Birth profile");
        return KundliService.ToInput(profile);
    }

    private static MatchReportDto ToDto(MatchReport m) =>
        new(m.Id,
            AstroJson.Deserialize<BirthInput>(m.BoyInputJson),
            AstroJson.Deserialize<BirthInput>(m.GirlInputJson),
            AstroJson.Deserialize<MatchResult>(m.ResultJson),
            m.Provider,
            AstroJson.Deserialize<AstrologySettings>(m.SettingsJson),
            m.CreatedAt);

    [LoggerMessage(Level = LogLevel.Warning, Message = "Astrology provider {Provider} failed to calculate a match")]
    private partial void LogProviderFailed(Exception exception, string provider);
}
