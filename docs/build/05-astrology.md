# 1.5 — Astrology: Kundli, matching, Panchang, horoscope

## Goal
Users get accurate Kundli, matching, Panchang and daily horoscope in Hindi and English. All calculations come from VedAstro through our own provider layer and are cached in our database.

## Before coding
- Read the **current VedAstro API documentation** (vedastro.org) and list the exact calls needed for each item below. Do not guess endpoints or response fields. If something we need is not available, report it and propose an alternative.
- Confirm with the owner: ayanamsa (default Lahiri), node type (true/mean Rahu), Vimshottari year length.

## Scope
1. **Provider layer** (Infrastructure)
   - `IAstrologyProvider` with methods: `GetChartAsync(BirthInput)`, `GetMatchAsync(BirthInput boy, BirthInput girl)`, `GetPanchangAsync(date, place)`.
   - Our own DTOs: `ChartResult` (lagna, planets with sign/degree/house/nakshatra/pada/retrograde/dignity, houses, vargas D1 D2 D3 D7 D9 D10 D12, Vimshottari maha/antar/pratyantar with dates, Manglik with notes), `MatchResult` (8 kootas with obtained/max, total /36, Nadi/Bhakoot dosha flags, Manglik of both, verdict), `PanchangResult` (sunrise/sunset, tithi+end time, nakshatra+end time, yoga, karana, vara, paksha, Rahu Kaal, Yamaganda, Gulika, Abhijit).
   - `VedAstroProvider`: typed HttpClient, API key from Key Vault/user-secrets, timeout 10 s, retry with backoff (Polly), circuit breaker, mapping to our DTOs. Settings used are recorded with each result.
   - Mapping tests using saved sample VedAstro responses (fixtures).
2. **Storage and cache**
   - `Chart` (BirthProfileId, Provider, SettingsJson, ResultJson, RawJson, CreatedAt). Recalculate only when birth details change.
   - `MatchReport` (UserId, both birth inputs, ResultJson, RawJson).
   - `PanchangCache` (DateLocal, PlaceKey, ResultJson) — one call per city per day.
   - If VedAstro fails: return the cached result if any; otherwise 503 with a friendly message.
3. **Horoscope content**
   - `Horoscope` (AstrologerId, Sign, Date, Period `Daily`, TextEn, TextHi, Status Draft/Published, PublishedAt).
   - Admin: calendar/list per date with 12 signs, edit English + Hindi, copy previous day as a draft, publish, schedule.
   - Public `GET /horoscopes/daily?date=&sign=` (published only; falls back to a friendly "coming soon").
4. **API**
   - `GET /me/birth-profiles/{id}/kundli` (cached chart), `POST /kundli/preview` (for a person who is not saved).
   - `POST /matching` → saves and returns `MatchResult`; `GET /me/matching` history.
   - `GET /panchang?date=&lat=&long=&tz=`.
   - Admin: `GET /admin/users/{id}/kundli/{birthProfileId}` (astrologer views before a session).
5. **Mobile screens**
   - Kundli tab: choose birth profile → overview (lagna, moon sign, nakshatra, Manglik) → tabs: Charts (North Indian style chart drawn with SVG, D1/D9 switch, other vargas in a picker), Planets table, Dasha (expandable maha → antar → pratyantar, current period highlighted), Manglik details.
   - Matching: two-person form (pick saved profiles or enter new), result with score ring, 8-koota table with meaning, dosha notes, history list.
   - Panchang: today for user's city, date picker, all elements with end times.
   - Horoscope: sign grid, today's text; home screen card for the user's moon sign.
   - Chart labels, planet names, signs and nakshatras in both languages.
6. **Tests**
   - A "golden set" of at least 10 birth charts with expected lagna, moon sign, nakshatra/pada and current dasha; an integration test checks our mapped output against them.

## Out of scope
Our own engine, PDF export, festivals, muhurat, numerology.

## Acceptance criteria
- [ ] Kundli for a saved profile loads in under 2 s after the first calculation.
- [ ] D1 and D9 charts render correctly in North Indian style.
- [ ] Matching shows all 8 kootas with correct maxima (1, 2, 3, 4, 5, 6, 7, 8 = 36).
- [ ] Panchang matches a reference Panchang for 5 sample dates/cities.
- [ ] Astrologer can write and publish all 12 horoscopes for a day in admin; app shows them in the right language.
- [ ] VedAstro down → cached data still shows; no crash.

## Prompt
```
Read CLAUDE.md and docs/build/05-astrology.md.
Start by reading the current VedAstro API docs and send me the list of calls you will use and any gaps.
Wait for my OK, then implement sub-phase 1.5 on branch feature/1.5-astrology: backend first, then admin, then mobile.
If this is too big for one session, stop after the backend + admin horoscope editor and tell me.
Finish with the report from CLAUDE.md §7 and update PROGRESS.md.
```
