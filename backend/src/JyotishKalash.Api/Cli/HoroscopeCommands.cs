using System.Globalization;
using System.Text.Json;
using JyotishKalash.Application.Astrology;
using JyotishKalash.Application.Horoscopes;
using JyotishKalash.Domain.Astrology;
using JyotishKalash.Infrastructure.ContentGeneration;
using Microsoft.Extensions.Options;

namespace JyotishKalash.Api.Cli;

/// <summary>
/// <c>dotnet run --project src/JyotishKalash.Api -- horoscopes &lt;command&gt; [options]</c>: backfill, dry-run and sky-cache
/// commands that use the same services as the scheduler. Returns a process exit code.
/// </summary>
public static class HoroscopeCommands
{
    public const string Name = "horoscopes";

    private const string Usage = """
        Usage: horoscopes <command> [options]

          generate --period daily|monthly|yearly --from yyyy-MM-dd [--to yyyy-MM-dd] [--rashi leo,virgo] [--lang en,hi] [--force]
              Writes and saves horoscopes for every period from --from to --to (default: just --from).
              Typed entries are never touched; generated ones are rewritten only with --force.
          dry-run [--period daily] [--date yyyy-MM-dd] [--rashi leo]
              Prints the fact sheet and template text for one Rashi as JSON. Saves no horoscopes.
          sky --from yyyy-MM-dd [--to yyyy-MM-dd]
              Fetches and caches the sky data for each date (06:00 at the reference place).
          benchmark --profiles offline,gemini,groq [--period daily] [--date yyyy-MM-dd] [--rashi leo] [--lang en,hi]
                    [--facts facts.json] [--out folder]
              Writes the same fact sheets with each text service and saves texts, metrics and blind review sheets
              to --out (default benchmark-<date>). Profiles other than "offline" are configured under
              ContentGeneration:Benchmark:Profiles:<name> (keys in user-secrets). Saves nothing in the database.
        """;

    private static readonly JsonSerializerOptions Indented = new(AstroJson.Options) { WriteIndented = true };

    public static async Task<int> RunAsync(IServiceProvider services, string[] args, TextWriter output, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(services);
        ArgumentNullException.ThrowIfNull(args);
        ArgumentNullException.ThrowIfNull(output);

        Options options;
        try
        {
            options = Options.Parse(args);
        }
        catch (FormatException ex)
        {
            await output.WriteLineAsync(ex.Message);
            await output.WriteLineAsync(Usage);
            return 2;
        }

        await using var scope = services.CreateAsyncScope();
        var provider = scope.ServiceProvider;
        try
        {
            return options.Command switch
            {
                "generate" => await GenerateAsync(provider, options, output, cancellationToken),
                "dry-run" => await DryRunAsync(provider, options, output, cancellationToken),
                "sky" => await SkyAsync(provider, options, output, cancellationToken),
                "benchmark" => await BenchmarkAsync(provider, options, output, cancellationToken),
                _ => await PrintUsageAsync(output),
            };
        }
        catch (FormatException ex)
        {
            await output.WriteLineAsync(ex.Message);
            return 2;
        }
    }

    private static async Task<int> PrintUsageAsync(TextWriter output)
    {
        await output.WriteLineAsync(Usage);
        return 2;
    }

    private static async Task<int> GenerateAsync(IServiceProvider provider, Options options, TextWriter output, CancellationToken cancellationToken)
    {
        var period = options.Period ?? throw new FormatException("--period is required.");
        var from = HoroscopePeriods.Start(period, options.From ?? throw new FormatException("--from is required."));
        var to = HoroscopePeriods.Start(period, options.To ?? from);
        if (to < from)
        {
            throw new FormatException("--to is before --from.");
        }

        var generation = provider.GetRequiredService<HoroscopeGenerationService>();
        var request = new GenerationRequest(options.Rashis, options.Languages, options.Force);
        var failed = false;
        for (var start = from; start <= to; start = HoroscopePeriods.Shift(period, start, 1))
        {
            var report = await generation.GenerateAsync(period, start, request, cancellationToken);
            var counts = string.Join(", ", Enum.GetValues<GenerationOutcome>()
                .Select(o => (o, n: report.Count(o)))
                .Where(x => x.n > 0)
                .Select(x => $"{x.o}: {x.n}"));
            await output.WriteLineAsync(string.Create(CultureInfo.InvariantCulture,
                $"{period} {start:yyyy-MM-dd} [{report.Generator}] {(report.Error ?? counts)}"));
            failed |= report.Error is not null;
        }

        return failed ? 1 : 0;
    }

    private static async Task<int> DryRunAsync(IServiceProvider provider, Options options, TextWriter output, CancellationToken cancellationToken)
    {
        var period = options.Period ?? HoroscopePeriod.Daily;
        var sky = provider.GetRequiredService<SkyDataService>();
        var start = HoroscopePeriods.Start(period, options.Date ?? options.From ?? sky.Today());
        var rashi = options.Rashis?.FirstOrDefault() ?? ZodiacSign.Aries;

        var sheets = await provider.GetRequiredService<FactSheetService>().BuildAsync(period, start, cancellationToken);
        var sheet = sheets.First(s => s.Rashi == rashi);
        var writer = new HoroscopeWriter(new OfflineTextGenerator(),
            provider.GetRequiredService<IOptions<HoroscopeOptions>>(),
            provider.GetRequiredService<ILogger<HoroscopeWriter>>());

        var languages = options.Languages ?? new HashSet<ContentLanguage> { ContentLanguage.En, ContentLanguage.Hi };
        var written = new Dictionary<string, object?>();
        foreach (var language in languages.Order())
        {
            var result = await writer.WriteAsync(sheet, language, [], cancellationToken);
            written[language.ToString().ToLowerInvariant()] = new { result.Passed, result.Attempts, result.Issues, result.Content };
        }

        await output.WriteLineAsync(JsonSerializer.Serialize(new { facts = sheet, content = written }, Indented));
        return 0;
    }

    private static async Task<int> SkyAsync(IServiceProvider provider, Options options, TextWriter output, CancellationToken cancellationToken)
    {
        var from = options.From ?? throw new FormatException("--from is required.");
        var to = options.To ?? from;
        if (to < from)
        {
            throw new FormatException("--to is before --from.");
        }

        var sky = provider.GetRequiredService<SkyDataService>();
        var missing = 0;
        foreach (var date in SkyDataService.Dates(from, to, 1))
        {
            try
            {
                await sky.GetAsync(date, cancellationToken);
            }
            catch (SkyDataMissingException ex)
            {
                missing++;
                await output.WriteLineAsync($"{date:yyyy-MM-dd}: {ex.Message}");
            }
        }

        var total = to.DayNumber - from.DayNumber + 1;
        await output.WriteLineAsync(string.Create(CultureInfo.InvariantCulture, $"{total - missing} of {total} dates cached."));
        return missing == 0 ? 0 : 1;
    }

    private static async Task<int> BenchmarkAsync(IServiceProvider provider, Options options, TextWriter output, CancellationToken cancellationToken)
    {
        var names = options.Profiles ?? throw new FormatException("--profiles is required (e.g. offline,gemini,groq).");
        var configuration = provider.GetRequiredService<IConfiguration>();
        var clock = provider.GetRequiredService<TimeProvider>();
        List<BenchmarkProfile> profiles;
        try
        {
            profiles = names
                .Select(n => BenchmarkGenerators.Create(n, configuration.GetSection($"{BenchmarkProfileOptions.SectionName}:{n}").Get<BenchmarkProfileOptions>(), clock))
                .ToList();
        }
        catch (InvalidOperationException ex)
        {
            await output.WriteLineAsync(ex.Message);
            return 2;
        }

        IReadOnlyList<HoroscopeFactSheet> sheets;
        if (options.Facts is { } factsFile)
        {
            // Re-use the exact input of an earlier run, so a later service is compared on the same facts.
            sheets = JsonSerializer.Deserialize<List<HoroscopeFactSheet>>(await File.ReadAllTextAsync(factsFile, cancellationToken), AstroJson.Options)
                ?? throw new FormatException($"{factsFile} has no fact sheets.");
        }
        else
        {
            var period = options.Period ?? HoroscopePeriod.Daily;
            var start = HoroscopePeriods.Start(period, options.Date ?? options.From ?? provider.GetRequiredService<SkyDataService>().Today());
            sheets = await provider.GetRequiredService<FactSheetService>().BuildAsync(period, start, cancellationToken);
        }

        if (options.Rashis is { } only)
        {
            sheets = sheets.Where(s => only.Contains(s.Rashi)).ToList();
        }

        var languages = (options.Languages ?? new HashSet<ContentLanguage> { ContentLanguage.En, ContentLanguage.Hi }).Order().ToList();
        var folder = Path.GetFullPath(options.Out ?? string.Create(CultureInfo.InvariantCulture, $"benchmark-{sheets[0].Period.ToString().ToLowerInvariant()}-{sheets[0].Start:yyyy-MM-dd}"));
        await output.WriteLineAsync(string.Create(CultureInfo.InvariantCulture,
            $"{sheets.Count} fact sheet(s) × {languages.Count} language(s) × {profiles.Count} profile(s); results in {folder}"));

        var entries = await ContentBenchmark.RunAsync(
            sheets, profiles, languages, provider.GetRequiredService<IOptions<HoroscopeOptions>>().Value, output.WriteLineAsync, cancellationToken);
        var summaries = ContentBenchmark.Summarise(entries, profiles);
        await ContentBenchmark.WriteReportsAsync(folder, sheets, entries, summaries, BenchmarkGenerators.BlindOrder(names), cancellationToken);
        await output.WriteLineAsync(await File.ReadAllTextAsync(Path.Combine(folder, "summary.md"), cancellationToken));
        return 0;
    }

    /// <summary>Parsed command line (after "horoscopes").</summary>
    internal sealed record Options(
        string Command,
        HoroscopePeriod? Period,
        DateOnly? From,
        DateOnly? To,
        DateOnly? Date,
        IReadOnlySet<ZodiacSign>? Rashis,
        IReadOnlySet<ContentLanguage>? Languages,
        bool Force,
        IReadOnlyList<string>? Profiles = null,
        string? Facts = null,
        string? Out = null)
    {
        public static Options Parse(string[] args)
        {
            var command = args.Length > 0 ? args[0] : "help";
            var values = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            var force = false;
            for (var i = 1; i < args.Length; i++)
            {
                var name = args[i];
                if (name == "--force")
                {
                    force = true;
                }
                else if (name.StartsWith("--", StringComparison.Ordinal) && i + 1 < args.Length)
                {
                    values[name[2..]] = args[++i];
                }
                else
                {
                    throw new FormatException($"Unexpected argument '{name}'.");
                }
            }

            return new Options(
                command,
                values.TryGetValue("period", out var p) ? ParseEnum<HoroscopePeriod>(p, "--period") : null,
                ParseDate(values, "from"),
                ParseDate(values, "to"),
                ParseDate(values, "date"),
                values.TryGetValue("rashi", out var r) ? ParseList<ZodiacSign>(r, "--rashi") : null,
                values.TryGetValue("lang", out var l) ? ParseList<ContentLanguage>(l, "--lang") : null,
                force,
                values.TryGetValue("profiles", out var profiles)
                    ? profiles.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries).Distinct(StringComparer.Ordinal).ToList()
                    : null,
                values.GetValueOrDefault("facts"),
                values.GetValueOrDefault("out"));
        }

        private static DateOnly? ParseDate(Dictionary<string, string> values, string name) =>
            !values.TryGetValue(name, out var value) ? null
            : DateOnly.TryParseExact(value, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var date) ? date
            : throw new FormatException($"--{name} must be yyyy-MM-dd.");

        private static T ParseEnum<T>(string value, string name)
            where T : struct, Enum =>
            Enum.TryParse<T>(value, ignoreCase: true, out var parsed) && Enum.IsDefined(parsed)
                ? parsed
                : throw new FormatException($"{name}: unknown value '{value}'.");

        private static HashSet<T> ParseList<T>(string value, string name)
            where T : struct, Enum =>
            [.. value.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries).Select(v => ParseEnum<T>(v, name))];
    }
}
