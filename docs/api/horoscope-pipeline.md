# Horoscope pipeline (Rashiphal)

The server writes daily, monthly and yearly horoscopes for the 12 Rashis in English and Hindi. The app only reads
finished horoscopes through `GET /api/v1/horoscopes/{daily|monthly|yearly}`. No astrology key or text-service key
is ever in the app.

## How it works

```
VedAstro ──► SkyDataService ──► FactSheetService ──► HoroscopeWriter ──► QualityChecker ──► Horoscopes table
            (SkySnapshots cache)   (Gochara rules)     (ITextGenerator)    (rewrite up to 2×)
```

1. **Sky data.** One snapshot a day: the nine grahas (sidereal longitude, sign, nakshatra/pada, retrograde,
   combust, speed) at **06:00 IST at New Delhi** (28.6139 N, 77.2090 E), Lahiri. It goes through
   `IAstrologyProvider.GetSkyPositionsAsync` and is stored in `SkySnapshots`. A stored date is never fetched again.
   A failed date is stored as `Missing` and retried on the next run.
2. **Fact sheet.** `GocharaEngine` counts each graha's house from the Rashi (Moon sign = 1st). It marks each one
   favourable, neutral or challenging from `Horoscopes/Data/gochara-rules.json`. It adds Sade Sati phase or Dhaiya,
   retrograde and combust grahas, and the sky events in the period: sign changes, Sankranti, retrograde/direct
   stations, Amavasya, Purnima and eclipses. Event dates are interpolated between daily snapshots.
   - Daily facts also carry the Panchang **at sunrise** (vara, tithi, paksha, yoga, karana). They come from
     `PanchangService`; if that fails, the tithi comes from the Sun–Moon positions.
   - Monthly facts use every day of the month.
   - Yearly facts sample weekly and narrow each change down to the day. They keep only Jupiter, Saturn,
     Rahu/Ketu and eclipses.
3. **Writer.** `WritingBrief` turns the facts into instructions, the JSON schema, a suggested rating and one
   lucky graha. The lucky graha rotates by Rashi and date (daily: the weekday lord, the Rashi lord or the lord of the
   Moon's sign; monthly: the Rashi lord or the lord of the Sun's sign), so signs on the same day get different
   numbers and colours. It also adds the last 14 daily or 3 monthly entries of the same Rashi so the new text does not repeat
   them. The brief goes to `ITextGenerator`. The writer must use only the facts given.
   - **Remedy:** the brief names up to three challenged grahas (slow ones first; else the Rashi lord) and offers up to four
     traditional remedies for them from the shared remedy bank (`OfflinePhrases.cs`) that no other Rashi of the same period
     has yet. Each Rashi therefore gets a different remedy; the check below rejects one that repeats another Rashi's.
4. **Quality checks** (`QualityChecker`):
   - shape and word counts per section (from the style guide)
   - lucky number and colour come from the hints; the rating is within 1 of the suggestion
   - key dates fall in the period
   - no banned or unsafe phrases; Hindi is in Devanagari
   - every graha, sign, house, retrograde, Sade Sati/Dhaiya, eclipse, Amavasya or Purnima that is mentioned
     matches the facts
   - no heavy overlap with recent entries
   - the remedy is not one another Rashi already has for the same period (same practice, even if reworded)

   A failing text is sent back with the problems, up to `MaxRewrites` (2) times.
5. **Save.** One `Horoscopes` row per astrologer + period + date + Rashi. It holds both languages (`ContentEnJson`,
   `ContentHiJson`, plain `TextEn`/`TextHi`), plus the fact sheet and a generation record (generator, rules and
   style versions, attempts, open issues, and the calls, tokens and seconds each language took). Status:
   - **NeedsReview** (the default): the entry waits for the astrologer in the admin panel.
   - **Published**: only when auto-publish is on for the period (`AutoPublishDaily`/`AutoPublishMonthly`, both off
     by default), both languages passed the checks and the generator is live. Yearly entries are never auto-published.

Rows typed or edited in the admin panel (`Source = Manual`) are never overwritten by the scheduler or the CLI.

**What is protected**

- If the text service gives nothing usable for a sign (outage, or no valid JSON after every rewrite), nothing is saved
  for that sign. The next run writes it.
- A published entry is never rewritten: `--force` skips it, and **Regenerate** returns 409 until the day is unpublished.
- Every row has a SQL `rowversion`. A save based on an older read fails instead of overwriting a newer change (for
  example an astrologer's edit made while a regeneration was waiting for the text service). Regenerate then returns 409.
- Template text from the `offline` writer is stored with generator `offline`. The admin panel shows it as **Template text
  (not AI)**, and publishing a day that still has template text is refused (409) until those signs are edited or
  regenerated. Auto-publish never publishes it.

## Version history

`HoroscopeVersions` keeps a snapshot after every change: generated, regenerated, edited, copied from the previous
period, published and unpublished. Each snapshot holds both languages (sections and plain text), status, the
generation record and who did it (null for the pipeline), numbered 1, 2, 3 … per sign. Rows are never updated or
deleted. The migration adds version 1 for every existing horoscope.

`GET /admin/horoscopes/{date}/{sign}/versions?period=` lists them, newest first. The fact sheet is not copied into each
version; it can be rebuilt from `SkySnapshots` and the rules version in the generation record.

## Schedule

`HoroscopeGenerationJob` runs once a day at `DailyRunTime` (01:00 IST), plus once a minute after the app starts.
The start-up run only fills gaps, such as a day missed while the app was down. It holds a SQL Server app lock, so
only one instance writes at a time. It writes:

| Period | When | What |
|---|---|---|
| Daily | every run | today and the next 2 days (`DailyDaysAhead` = 3) |
| Monthly | every run | this month, if it is missing (e.g. the app went live mid-month) |
| Monthly | from the 20th (`MonthlyFromDay`) | next month |
| Yearly | before 1 December | this year, if it is missing |
| Yearly | from 1 December (`YearlyFromMonth`/`YearlyFromDay`) | next year |

Existing entries are skipped, so the job only fills gaps. It does nothing while `ContentGeneration:Provider` is
`none` or `offline`.

## Daily approval in the admin panel

Today the astrologer approves every day before users see it:

1. The job writes each day 3 days ahead. The calendar marks it orange, **To review**, and a banner on the
   Horoscopes page lists every day that is waiting.
2. The astrologer opens the day. Each sign shows its sections (English and Hindi tabs), a **Generated** tag and,
   if a check failed, the reason ("Checks to look at").
3. They read, edit any section and **Save** (the sign then belongs to the astrologer: the generator will not
   change it again), or press **Regenerate** to have it written again.
4. **Publish…** publishes all 12 signs now, or at a chosen time (default 05:00 IST on that day). Until then the
   app shows "will be published soon".

If nobody publishes a day, it never goes live; nothing is published on its own.

**Moving to automatic publishing later:** set `Horoscopes__AutoPublishDaily=true` (and `…Monthly`) in the App
Service settings (`infra/staging/main.bicep`). Entries that pass every check then publish themselves; the rest still
wait in the review list.

## Settings

| Key (env var: `:` → `__`) | Default | Notes |
|---|---|---|
| `ContentGeneration:Provider` | `none` | `none`, `offline` (template text for tests; never published) or `chat-completions` |
| `ContentGeneration:BaseUrl`, `:Model`, `:ApiKey` | – | from the chosen service; key in user-secrets / Key Vault only |
| `ContentGeneration:AuthHeader`, `:AuthScheme` | `Authorization`, `Bearer` | for services that use another header |
| `ContentGeneration:ResponseFormat` | `json_object` | `json_schema` if the service supports it, `none` otherwise |
| `ContentGeneration:MaxTokensField`, `:MaxOutputTokens`, `:Temperature` | `max_tokens`, 3000, 0.8 | |
| `ContentGeneration:ReasoningEffort` | empty | `reasoning_effort` for thinking models (`minimal`, `low`, …); empty = not sent. Thinking tokens count against `MaxOutputTokens` |
| `ContentGeneration:TimeoutSeconds`, `:MaxRetries` | 120, 2 | |
| `Horoscopes:AutomationEnabled` | `true` | turns the scheduler off |
| `Horoscopes:DailyRunTime` | `01:00` | IST time of the daily run (HH:mm) |
| `Horoscopes:AutoPublishDaily` / `Monthly` / `Yearly` | `false` / `false` / `false` | on = publish passing entries without review |
| `Horoscopes:MaxRewrites` | 2 | |
| `Horoscopes:Reference*`, `:TimeZoneId`, `:SnapshotTime` | New Delhi, `Asia/Kolkata`, `06:00` | changing them starts a new cache key |
| `VedAstro:RequestsPerMinute` | empty | empty = 5/min without an API key, unlimited with one |

To change the text service, set the `ContentGeneration` values; no code changes. A new kind of service needs one
new `ITextGenerator` class, registered in `Infrastructure/DependencyInjection.cs`.

### Gemini and Groq

Both work with `Provider = chat-completions` (checked against their documentation on 2026-12-09):

| Setting | Gemini | Groq |
|---|---|---|
| `BaseUrl` | `https://generativelanguage.googleapis.com/v1beta/openai/` | `https://api.groq.com/openai/v1/` |
| `Model` | `gemini-3.5-flash-lite` (stable) or `gemini-3.6-flash` | `openai/gpt-oss-120b` (`llama-3.3-70b-versatile` was shut down in Aug 2026) |
| `AuthHeader` / `AuthScheme` | `Authorization` / `Bearer` (defaults) | same |
| `MaxTokensField` | `max_tokens` | `max_completion_tokens` |
| `ReasoningEffort` | `minimal` (Gemini 3.x thinking cannot be turned off) | `low` |
| `MaxOutputTokens` | 8000 | 8000 |
| `ResponseFormat` | `json_schema` (tested 2026-12-09: with `json_object` Gemini adds fields of its own, which the checks reject) | `json_object`, or `json_schema` (strict) |

Gemini's free tier lets Google use the requests to improve its products; use a paid key for staging.

### Comparing services (benchmark)

```bash
dotnet run --project src/JyotishKalash.Api -- horoscopes benchmark --profiles offline,gemini,groq --date 2026-12-15
```

Each profile (`offline` is built in; others are configured under `ContentGeneration:Benchmark:Profiles:<name>`, see
`.env.example`, with the keys in user-secrets) writes the same 12 fact sheets in English and Hindi through the production
writer and checks. Nothing is saved in the database. The output folder holds:

- `facts.json`: the input. Pass it back with `--facts` to test another service later on exactly the same facts.
- `summary.md` / `summary.csv`: checks passed first time and after rewrites, issues left by kind (`fact` = astrological
  consistency, `length` = word limits, `script` = Hindi not in Devanagari, …), words, how alike the 12 signs read,
  tokens, estimated cost and time.
- `<profile>/<rashi>.<lang>.json`: every result.
- `review/A.md`, `B.md`, …: one sheet per service for the astrologer, with the facts, both languages and a score table
  (Jyotish, English, Hindi). `review/key.md` says which letter is which; keep it from the reviewer until the scores are in.

`DelayBetweenCallsMs` paces services with tight per-minute limits.

## Running it by hand

From `backend/`:

```bash
dotnet run --project src/JyotishKalash.Api -- horoscopes dry-run --period daily --date 2026-12-10 --rashi leo
```

```bash
dotnet run --project src/JyotishKalash.Api -- horoscopes generate --period daily --from 2026-12-01 --to 2026-12-31
```

```bash
dotnet run --project src/JyotishKalash.Api -- horoscopes generate --period yearly --from 2027-01-01 --rashi leo,virgo --lang hi --force
```

```bash
dotnet run --project src/JyotishKalash.Api -- horoscopes sky --from 2027-01-01 --to 2027-12-31
```

- `dry-run` prints the fact sheet and the template text as JSON. It saves no horoscopes; sky data is still cached.
- `generate` uses the configured generator. `--force` rewrites generated entries; typed entries are never rewritten.
  `--lang` limits a forced rewrite to one language.
- `sky` fills the snapshot cache ahead of time. Without a VedAstro key this is about 2 minutes a day of data
  (9 calls per date, 5 calls a minute).

## Admin endpoints

- `GET /admin/horoscopes/review?period=&page=&pageSize=`: entries waiting for review, with their open issues.
- `POST /admin/horoscopes/{date}/{sign}/regenerate?period=`: rewrites one entry, typed or not, and leaves it for
  review. Returns 409 for a published entry (unpublish first) or one changed meanwhile, and 503 (nothing changed) if the
  sky data or the text service is unavailable. Audited; the earlier text stays in the version history.
- `GET /admin/horoscopes/{date}/{sign}/versions?period=`: the version history, newest first.
- `PUT /admin/horoscopes/{date}/{sign}/content?period=`: saves edited sections in both languages
  (`{ contentEn, contentHi, publish }`). The entry becomes `Manual`, so the scheduler will not touch it. Audited.
- The existing editor endpoints still work. Saving plain text turns a generated entry into a manual one.

Public responses carry `contentEn`/`contentHi` (sections) next to `textEn`/`textHi` and are cached for 5 minutes.

## Staging

`infra/staging/main.bicep` sets the approval mode (`Horoscopes__AutoPublish*=false`) and takes the text service as
parameters. Steps:

1. Store the service's key yourself as the Key Vault secret `ContentGenerationApiKey`.
2. Deploy the infrastructure with the provider, URL and model set, then deploy the API:

```bash
CONTENT_PROVIDER=chat-completions CONTENT_BASE_URL=<service base URL> CONTENT_MODEL=<model> ADMIN_EMAIL=<owner email> infra/scripts/deploy-staging.sh infra
```

For Gemini also set `CONTENT_RESPONSE_FORMAT=json_schema CONTENT_REASONING_EFFORT=minimal CONTENT_MAX_OUTPUT_TOKENS=8000`.
`CONTENT_MAX_TOKENS_FIELD` defaults to `max_tokens`.

```bash
infra/scripts/deploy-staging.sh api
```

`infra/scripts/deploy-staging.sh secrets` reports whether `ContentGenerationApiKey` is set (never its value).
Before that, the provider stays `none` and nothing is generated.

## Editing the rules and the style

- **Gochara table:** `backend/src/JyotishKalash.Application/Horoscopes/Data/gochara-rules.json`. It lists the
  favourable houses (and optional neutral ones) per graha. Bump `version`; it is stored with every entry.
  Vedha is not applied yet. `GocharaRules.ApplyVedha` is the place to add it.
- **Style guide:** `.../Horoscopes/Data/horoscope-style.json`. It holds the tone, Hindi guidance, word counts,
  banned and unsafe phrases, remedy examples, and lucky number and colour per graha. Bump `version` after a change.
- **Offline writer:** `OfflineTextGenerator` with its phrase banks in `OfflinePhrases.cs` (English and Hindi
  side by side). Each sign's text comes from its own facts:
  - the overview from the Moon's house (daily), the Sun's (monthly) or Jupiter's and Saturn's (yearly), plus one
    highlight (a day's event, Sade Sati or Dhaiya, or a well- or badly-placed graha);
  - each section's tone from its graha (love Venus, career Mercury/Sun/Saturn, money the Moon's house for daily,
    health Mars);
  - the remedy from the hardest-placed graha.
  Lines are picked by a stable hash of Rashi, date and section, and lines the sign used in its recent entries are
  skipped. Daily sections are one sentence, monthly and yearly two. It is fit for testing and as a fallback; a
  real text service still reads more naturally.
- Both files are embedded in the build, so a change needs a deploy. Unit tests read the same files.

## Known approximations

- Positions are taken at 06:00 IST, but the Panchang is taken at sunrise. Before sunrise the Moon may still be in
  the previous nakshatra.
- Eclipses are found from the Sun's distance to Rahu/Ketu at Amavasya or Purnima (limits of 17° solar and 11.5°
  lunar). Whether an eclipse is visible from India is **not** checked, so a text may mention an eclipse that
  cannot be seen here.
- Sign-change and station dates are interpolated between daily snapshots, so a time near midnight may be off by
  one day.
- One reference place is used for all users. These are Moon-sign (Rashi) horoscopes, not personal charts.

## Open questions for the astrologer

None of these are changed in code until the astrologer answers.

1. **Vedha.** Apply it? If yes: the obstruction pairs per graha, the Sun–Saturn and Moon–Mercury exemptions, whether
   Rahu/Ketu take part, and whether Vipreet Vedha is used.
2. **Eclipses.** Mention eclipses not visible from India? Count penumbral lunar eclipses (the 11.5° limit can include
   some)? Suggested: a short eclipse list (date, kind, visible in India) the astrologer confirms, overriding detection.
3. **Event dates near midnight.** Date Amavasya/Purnima by the moment, or by the tithi at sunrise as the Panchang does?
   Does a Sankranti after sunset count for the next day?
4. **Moon at sunrise or 06:00.** In winter Delhi's sunrise is up to 07:15, so on some mornings the Moon's sign (06:00)
   and nakshatra (sunrise) can disagree. Take the day's Moon at sunrise?
5. **Gochara table.** Confirm Rahu/Ketu favourable in 3, 6 and 11 (some texts add the 10th for Rahu) and the rest
   of `gochara-rules.json` as shipped.
6. **Sade Sati and Dhaiya.** Confirm the 12th/1st/2nd and 4th/8th from the Moon, and whether the status changes on the day
   Saturn re-enters the previous sign while retrograde.
