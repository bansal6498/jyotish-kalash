# VedAstro integration (sub-phase 1.5)

Read from vedastro.org/API.html, the official Postman collection and live calls on 2026-12-02.
Apps never call VedAstro: everything goes through `IAstrologyProvider` → `VedAstroProvider`
(`backend/src/JyotishKalash.Infrastructure/Astrology/`).

## Basics

- `POST https://vedastro.zaishi.net/api/Calculate/{Method}`, PascalCase JSON body, header `x-api-key`.
  Without a key: 5 requests/minute (HTTP 429 after that). One Kundli needs 12 calls, so **a paid key is required**.
- Every body sends `"Ayanamsa": "LAHIRI"` (from `Astrology:Ayanamsa`).
- Time: `{"StdTime":"HH:mm dd/MM/yyyy +05:30","Location":{"Name","Longitude","Latitude"}}`. We send the UTC offset
  that the IANA zone had on the birth date, and only coordinates (no place name, so no personal label leaves us).
- Response: `{Status:"Pass"|"Fail", Input, Payload:{<Method>: …}}`; many numbers and booleans come back as strings.
- HttpClient: 10 s per attempt, 2 retries (exponential + jitter), circuit breaker (`Microsoft.Extensions.Http.Resilience`).

## Calls

| Feature | Calls | Cached |
|---|---|---|
| Kundli | `AllPlanetData` ×9, `AllHouseData` (House1), `DasaForLife` (`VimshottariJanma`, depth 3, `Options.YearConvention`), `KujaDosaScore` — in parallel | `Charts` row per birth profile, keyed by SHA-256 of birth input + provider + settings |
| Matching | `MatchReport` (stored raw only), `AllPlanetData` Moon + Mars per person | `MatchReports` row per request (last 50 per user) |
| Saturn transit table | `PlanetSignBoundaries` (Saturn, 25-year chunks one at a time, `PrecisionHours` 6; every sign stay to the minute, retrograde re-entries included), `PlanetSpeed` every 40 days then regula falsi to the hour around each sign change of the speed (stations). About 5,000 calls, 6 at a time; a call that still fails after the HTTP retries waits 30 s × attempt and tries again, up to 6 times. Built at startup by `TransitTableWarmup` (hourly retry on failure), served by `GET /api/v1/transits/saturn` | One `TransitTables` row per planet + provider; rebuilt only when the ayanamsa or range (`Astrology:TransitTableStart`/`End`, default 1900-01-01 → 2201-01-01) changes. 503 until the first build |
| Panchang | `SunriseTime`, `SunsetTime` (noon), `SunriseTime` (next day's noon, for the end of the Vedic day), `PanchangaTable` (visible sunrise + 2 min), `GetConstellationTransitStartTime` (Moon), `LunarDay` probes for the tithi end (~28 calls, k-ary search to the minute), `AllPlanetData` Sun + Moon for the two new moons (~8 calls, Newton steps). Rahu Kaal, Yamaganda, Gulika, Abhijit and the 16 Choghadiya (sunrise → next sunrise) are computed by us (`PanchangMath`) | `PanchangCache` row per IST date + place rounded to 0.01° + zone |

When VedAstro fails, the last stored result is served (`isStale: true` on Kundli); with nothing stored the API returns
503 `astrology.unavailable`.

## Gaps and how they are handled

1. **No Ashtakoota.** `MatchReport` is the South Indian kuta set (percentage). We compute the 8 kootas (36 points) in
   `Application/Astrology/GunaMilan.cs` from both Moon nakshatras/signs. Tables version `ashtakoota-v2`, stored with every
   match. Astrologer decision (2026-12-02): North Indian Ashtakoota, raw 36-point score kept; Nadi/Bhakoot dosha detected and approved cancellations (`DoshaCancellationRule`: Nadi same sign/different nakshatra, same nakshatra/different sign,
   same nakshatra and sign/different pada; Bhakoot same lord, mutual natural friends) are listed in `cancellations`
   without restoring points.
2. **Node is mean only** (not configurable in VedAstro). `Astrology:NodeType` must be `Mean`; startup fails otherwise.
   VedAstro returns `IsPlanetRetrograde=False` for Rahu; we always mark Rahu/Ketu retrograde. The flag is also wrong
   for a planet just before it stations direct, so retrograde comes from the sign of `PlanetSpeed`.
3. **Vimshottari year length:** `Astrology:DasaYearConvention` = `TrueSiderealSolar` (default, confirmed by the astrologer),
   `MeanTropical` or `Fixed360Days` (all three checked live).
4. **No tithi end time:** found by searching `LunarDay` (`ChangeFinder`). Nakshatra end uses the transit call. Yoga and
   karana end times are not shown.
5. **No Abhijit muhurta:** derived as the 8th of 15 day muhurtas between sunrise and sunset; none on Wednesdays
   (as drikpanchang).
8. **Sunrise/sunset are geometric** (Sun's centre on the horizon), 4–5 minutes later/earlier than printed Panchangs.
   `PanchangMath.ApparentSunTimes` moves them to the visible Sun (0.8333° below the horizon), using the altitude rate
   derived from day length and latitude. Rahu Kaal / Yamaganda / Gulika are then the weekday's eighth of that day
   (Sunday first — Rahu 8,2,7,5,6,4,3; Yamaganda 5,4,3,2,1,7,6; Gulika 7,6,5,4,3,2,1), so VedAstro's own kaal calls
   are no longer used. Minutes are printed with the seconds dropped, as drikpanchang does.
9. **`PanchangaTable.LunarMonth` is wrong around an Adhika month** (2026: VedAstro says Jyeshtha / Aashaadha-Adhika /
   Aashaadha; drikpanchang Adhika Jyeshtha / Nija Jyeshtha / Ashadha), although its Sun and Moon positions agree. We find
   the new moons that open and close the month and name it Amanta-style: the month after the Sun's sign at the opening
   new moon (Sun in Pisces → Chaitra); if the Sun has not changed sign by the closing new moon, it is Adhika.
10. **`Vara` turns at the geometric sunrise**, so just after visible sunrise it can still give the previous day. The
    weekday comes from the requested date (the Panchang day starts at that date's sunrise).
6. **Manglik is a score only** (`KujaDosaScore`). Our flag: Mars in house 1, 2, 4, 7, 8 or 12 from lagna or Moon; the
   VedAstro score is shown beside it. **Astrologer to confirm the rule and whether a score threshold applies.**
11. **Saturn ingress times differ from other almanacs by hours.** VedAstro's Lahiri runs ~15–25″ ahead of AstroSage's;
    at Saturn's ~2′/day that moves a sign change by several hours (more near a station). Dates match published
    almanacs within a day (`mobile/src/__tests__/fixtures/saturn-ingresses-reference.json`, 41 ingresses 2009–2059).
    Calling many `PlanetSignBoundaries` at once times out, so the chunks run one at a time (~2 s each).
7. VedAstro spellings (Jyesta, Pubba, Kaarteeka, Taitula…) are mapped to our enums in `VedAstroNames.cs`.

## Settings (`appsettings.json`)

```json
"Astrology": { "Ayanamsa": "LAHIRI", "NodeType": "Mean", "DasaYearConvention": "TrueSiderealSolar", "HomeTimeZoneId": "Asia/Kolkata",
               "TransitTableStart": "1900-01-01", "TransitTableEnd": "2201-01-01", "BuildTransitTablesOnStartup": true },
"VedAstro": { "BaseUrl": "https://vedastro.zaishi.net/api/", "ApiKey": "", "TimeoutSeconds": 10, "MaxRetries": 2 }
```

Changing a setting invalidates cached charts (the settings are part of the cache key); they are recalculated on the next
request. The key is set with user-secrets locally and Key Vault in Azure:

```bash
cd /Users/priyanshu/JyotishKalash/jyotish-kalash/backend/src/JyotishKalash.Api && dotnet user-secrets set "VedAstro:ApiKey" "<your key>"
```

## Golden set results (2026-12-02, 4 AstroSage charts)

- Lagna and all 9 planets: same sign, nakshatra, pada and D9; VedAstro's Lahiri is ~15–25″ ahead of AstroSage's
  (lagna ~20″). Rahu/Ketu agree, so AstroSage also uses the mean node.
- Mars houses (Manglik) agree.
- Mahadasha dates: 2 charts within 2 days, 2 charts 5–6 days earlier than AstroSage. Causes: the true solar year
  measures part-years by the Sun's real motion (AstroSage uses 365.25-day years) and the ~20″ Moon difference.
  `MeanTropical` was tried on all 4 charts and is not closer (3–6 days earlier vs 2–6), because the gap comes from the
  birth balance (Moon position), not the year length; the astrologer kept `TrueSiderealSolar`.

## Reference Panchang (2026-12-02, 5 drikpanchang pages)

`Astrology/panchang-golden.json` (`PanchangGoldenTests`, live with `VEDASTRO_API_KEY`): Baran and Toronto 2026-12-02,
Shivpuri 1944-12-13 (war time +06:30), Ajmer and New York 2026-05-20 (Adhika Jyeshtha). Sunrise, sunset, tithi,
nakshatra and their end times, yoga, karana, paksha, Amanta month incl. Adhika, Rahu Kaal, Yamaganda, Gulika and
Abhijit all match within 3 minutes, after fixes 8–10 above.

## Golden set

`backend/tests/JyotishKalash.UnitTests/Astrology/golden-set.json` holds reference charts (4 so far) checked by
`GoldenSetTests` against the live API when `VEDASTRO_API_KEY` is set. Mapping tests use saved real responses in
`Astrology/Fixtures/` (VedAstro's own sample: 16/10/1918 14:20, Bangalore; Panchang: Delhi, 02/12/2026).
