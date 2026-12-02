# Build progress

Claude updates this file at the end of every sub-phase.

| # | Sub-phase | Status | Branch | Date | Notes |
|---|---|---|---|---|---|
| 1.1 | Repo and tooling | Merged to `develop` — Docker and device checks pending | `feature/1.1-repo-tooling` | 2026-11-30 | Merged via PR #1. See open questions. |
| 1.2 | Backend foundation | Merged to `develop` — real Firebase login not yet tested | `feature/1.2-backend-foundation` | 2026-11-30 | 52 unit + 31 integration tests pass in CI (PR #5). Merged to `main` via PR #3 before CI finished; fix in PR #5. |
| 1.3 | Mobile foundation | Done — acceptance checked on a real Android phone (EAS development build) | `feature/1.3-mobile-foundation`, `feature/1.3-eas-project` | 2026-12-02 | Lint, typecheck, 30 Jest tests pass. Placeholder brand. |
| 1.4 | Admin foundation | Built on branch — mobile Help screen not yet seen on a device; PR not opened | `feature/1.4-admin-foundation` | 2026-12-02 | 76 unit + 42 integration tests (Azurite in Testcontainers), admin lint/typecheck/build, 33 mobile Jest tests pass locally. Admin checked in the browser as owner and astrologer (en + hi, tablet width). |
| 1.5 | Astrology | Backend + admin built on branch — **mobile screens not started**; needs VedAstro paid key and astrologer sign-off; PR not opened | `feature/1.5-astrology` | 2026-12-02 | 194 backend tests pass locally (1 golden-set test skipped without a key); admin lint/typecheck/build pass. Horoscope editor checked in the browser (save, copy, schedule, guard); Kundli view checked with real mapped VedAstro data. See open questions. |
| 1.6 | Consultations | Not started | | | |
| 1.7 | Payments | Not started | | | |
| 1.8 | Notifications | Not started | | | |
| 1.9 | Shop | Not started | | | |
| 1.10 | Pooja | Not started | | | |
| 1.11 | Hardening | Not started | | | |
| 1.12 | Infra and release | Not started | | | |

## Open questions / blockers

- **1.5 – Mobile not built yet:** Kundli tab, matching, Panchang and daily horoscope screens remain (stopped after backend + admin as the sub-phase allows). All API endpoints they need exist.
- **1.5 – VedAstro paid key needed:** the free tier is 5 calls/min; one Kundli is 12 calls, a new Panchang city/day ~35. Set it yourself (never in chat or committed config): `cd /Users/priyanshu/JyotishKalash/jyotish-kalash/backend/src/JyotishKalash.Api && dotnet user-secrets set "VedAstro:ApiKey" "<your key>"`; in Azure it goes in Key Vault as `VedAstro--ApiKey` (1.12).
- **1.5 – Astrologer decisions (2026-12-02):** Lahiri ayanamsa, mean node, true sidereal solar year for Vimshottari — all already the defaults. Matching: North Indian Ashtakoota, 36 points, boy/girl direction explicit; Nadi and Bhakoot dosha detected; approved cancellation exceptions shown separately, **raw score kept** (no points restored); Manglik kept outside the 36 points. Approved exceptions (implemented, tables `ashtakoota-v2`): Nadi — same sign/different nakshatra, same nakshatra/different sign, same nakshatra and sign/different pada; Bhakoot — same sign lord, or lords mutual natural friends. **Still open:** the Manglik rule.
- **1.5 – Acceptance still open:** golden set of 10+ birth charts (fill `backend/tests/JyotishKalash.UnitTests/Astrology/golden-set.json`, run with `VEDASTRO_API_KEY` set); reference Panchang for 5 dates/cities; Kundli < 2 s after first calculation and matching/Panchang/horoscope in the app need the mobile screens.
- **1.5 – Panchang yoga/karana end times not shown:** VedAstro gives only "% remaining"; tithi end is searched (~28 calls), nakshatra end comes from a transit call. Add yoga/karana the same way if the astrologer wants them.
- **1.5 – Account deletion:** `Charts` cascade from birth profiles and `MatchReports` from users, but account deletion itself is not built yet (no endpoint); match reports hold names and birth details of non-users and must be removed then.
- **1.4 – Mobile Help screen not seen on a device:** typecheck, lint and tests pass; open Profile → Help on the Android dev build to check it. Needs a JS reload only (no new native modules).
- **1.4 – Forced update and maintenance are configured but not enforced in the app:** `/app-config` returns `minAppVersion` and the maintenance message; the app only shows the support contact so far. Suggest adding the blocking screens in 1.11 (hardening).
- **1.4 – Production image hosting (1.12):** URLs point at the container (`Storage:PublicBaseUrl` empty) and the container is created only in Development. In Azure either enable anonymous blob read on the `media` container (account setting *Allow Blob anonymous access* + container level *Blob*) or put Azure CDN/Front Door in front and set `Storage:PublicBaseUrl`. Decide in 1.12.
- **1.4 – Admin refresh token in `localStorage`:** keeps the panel signed in across reloads/tabs but is readable by any script on the page (XSS). Consider an httpOnly, SameSite=Strict cookie for the admin refresh token in 1.11. Two tabs refreshing at the same instant can trip refresh-token reuse detection and sign both out (rare; re-login fixes it).
- **1.4 – Admin bundle is ~820 kB of JS (before gzip)** (Vite warns at 500 kB). Split routes with `lazy()` when more pages arrive.

- **1.3 – Brand assets are placeholders:** saffron/maroon/gold palette and a generated kalash icon/splash. Replace `src/theme/colors.ts`, the two hex values in `app.config.ts` and `assets/*.png` when the real logo/colours arrive.
- **1.3 – Play Integrity:** real (non-test) numbers on Android need the app's SHA-256 registered; release builds signed by Google Play need the Play App Signing key's fingerprints too (1.12).
- **1.2 – Integration tests run only in CI:** they use Testcontainers (SQL Server in Docker). They pass in GitHub CI; to run them locally, install Docker Desktop.
- **Branch flow:** 1.1 and 1.2 went feature → `main` → `develop`, and PR #3 was merged before CI finished. CLAUDE.md §9 says feature → `develop` (staging) → `main` (production). From 1.3: open PRs into `develop`, merge only when CI is green (consider GitHub branch protection requiring the CI checks).
- **1.2 – Astrologer name:** seeded as "Astrologer" / "ज्योतिषी" unless `Seed:Astrologer:*` is set; real names/bio come with the admin profile screen (1.4).
- **1.2 – GeoNames attribution:** CC BY 4.0 requires crediting GeoNames; add it to the app's About screen (1.3) and Play Store listing.
- **1.1 – Docker not installed** on the dev Mac: `docker compose up -d` (SQL Server 2022) has not been run yet. Install Docker Desktop and enable Rosetta.
- **1.1 – No Android emulator/device run yet:** the Android bundle compiles (`expo export`), but the health screen hasn't been seen on a device. Run `npx expo start` with Expo Go or an emulator.
- **1.1 – Node 24:** CI and `.nvmrc` use Node 24 LTS; the dev Mac still has Node 22.20 (it works, but install 24 to match).

## Decisions made during build

- 1.5 Provider: `IAstrologyProvider` (`GetChartAsync`, `GetMatchAsync`, `GetPanchangAsync`) → `VedAstroProvider`; calls and gaps in `docs/api/vedastro.md`. Results stored as our DTO JSON + raw responses + settings JSON. Settings in `Astrology:*` (`NodeType` must be `Mean`). HttpClient with `Microsoft.Extensions.Http.Resilience` 10 s/attempt, 2 retries, circuit breaker.
- 1.5 Caching: Kundli per birth profile keyed by SHA-256 of birth input + provider + settings (edit or setting change → recalculated); Panchang per IST date + place rounded to 0.01° + zone. Provider down → last stored result (`isStale`), else 503 `astrology.unavailable`. Matching results stored per request, last 50 per user.
- 1.5 Guna Milan computed by us (`GunaMilan.cs`, tables `ashtakoota-v2`) because VedAstro's `MatchReport` is the South Indian kuta set. Verdict from the raw total: < 18 not recommended, < 25 average, < 33 good, else excellent (thresholds to confirm). Match results carry `cancellations` (`{dosha, rule}`) plus `nadiDoshaActive`/`bhakootDoshaActive`; apps translate the rule keys.
- 1.5 Endpoints: `GET me/birth-profiles/{id}/kundli`, `POST kundli/preview`, `POST matching`, `GET/DELETE me/matching[/{id}]`, `GET panchang?date&lat&long&tz` (any signed-in user), `GET horoscopes/daily?date&sign` (anonymous), `admin/horoscopes*` (range, day, save sign, copy previous, publish/schedule, unpublish — all audited), `GET admin/users/{id}/kundli/{birthProfileId}`. User astrology endpoints rate-limited 20/min per user.
- 1.5 Horoscopes: one row per astrologer + date + sign (daily only); a day is published as a whole (all 12 signs need en + hi) at a time (now or scheduled); the app sees it once `PublishedAt` ≤ now. Dates are IST.
- 1.5 Admin: Horoscopes calendar + day editor (unsaved-changes guard), Kundli view from a user's birth profile with our own North Indian SVG chart (D1 + selectable varga, D9 beside it), planets, dasha, Manglik. Rahu/Ketu always shown retrograde.

- 1.4 Uploads: `POST /admin/uploads` (multipart `file`, ≤ 5 MB, JPEG/PNG/WebP by declared type **and** decoded content). SkiaSharp 4.158 (MIT; `SkiaSharp.NativeAssets.Linux.NoDependencies` for App Service Linux) decodes, applies EXIF orientation, shrinks to ≤ 1600 px, flattens transparency on white and re-encodes JPEG q85 — this also strips EXIF/GPS. ImageSharp was not used because of its split commercial licence. Decompression bombs refused above 40 MP.
- 1.4 Storage: `Azure.Storage.Blobs` 12.30.2 behind `IFileStorage`; one public container `media`, files `images/yyyy/MM/<uuid v7>.jpg`, `Cache-Control: public, max-age=31536000, immutable`. Local: Azurite (`mcr.microsoft.com/azure-storage/azurite`, blob only, `--skipApiVersionCheck`) in `docker-compose.yml`; `UseDevelopmentStorage=true` + `Storage:CreateContainer=true` in `appsettings.Development.json`. Integration tests use `Testcontainers.Azurite` 4.17.
- 1.4 Astrologer photo: `PUT /admin/astrologer` only accepts a `photoUrl` from our storage (prefix check). Consultation languages limited to 13 ISO 639-1 codes (hi, en, bn, gu, kn, ml, mr, or, pa, sa, ta, te, ur). Astrologer admins edit their linked astrologer; the owner edits the first (only) astrologer.
- 1.4 Settings: one `AppSettings` row (created on first save; defaults are empty). Fields: support phone/WhatsApp/email, Play Store/website/privacy/terms links (https only), maintenance on/off + en/hi message (both required while on), `minAppVersion` (`x.y.z`). Support phone accepts mobiles and landlines (+91 + 10 digits); WhatsApp must be a mobile. Public `GET /app-config` (anonymous, 60 s cache header) reshapes it for the app.
- 1.4 Admin accounts: routes `/admin/accounts*` (not `/admin/users`, which are app users). Owner only. Accounts are deactivated, never deleted; deactivation and password reset revoke all their refresh tokens; an owner cannot deactivate themself. New astrologer admins are linked to the single astrologer. `GET /admin/me` (any admin) restores the panel after a reload and returns 401 once deactivated.
- 1.4 Audit: `before`/`after` values stored for astrologer and settings updates (business data, no personal data); passwords never logged. Audit page filters by action, entity type and IST date range; `GET /admin/audit/filters` feeds the dropdowns. Added indexes on `AuditLogs.Action` and `ActorId` (migration `AddAppSettingsAndAuditIndexes`).
- 1.4 Admin UI: React Router 8 data router; `AuthProvider` + `RequireAuth`/`RequireRole` guards (owner-only pages show 404 to astrologers; the API enforces 403). Sidebar ≥ 1024 px, sheet menu below. shadcn components added: input, label, textarea, table, dialog, alert-dialog, dropdown-menu, select, switch, checkbox, separator, skeleton, avatar, sheet, sonner (without `next-themes`; light only), tooltip. Forms: react-hook-form 7 + zod 4 (messages are i18n keys); server 400 field errors map onto fields. Dates shown in IST.
- 1.4 Admin i18n: i18next 27 + react-i18next 18, `en`/`hi` JSON with typed keys; language saved in `localStorage`; `npm run lint` also runs `scripts/check-i18n.mjs` (same keys, same placeholders, no empty strings). The 1.1 `strings.ts` and health page are removed.
- 1.4 Mobile: Profile → Help (`src/app/(app)/help.tsx`) reads `/app-config` (no token, persisted for offline) and offers call / WhatsApp (`wa.me`) / email plus website, privacy and terms links.
- 1.4 Errors: request bodies over a size limit now return a 413 problem (`request.too_large`) instead of a 500.

- 1.3 Firebase Android BoM pinned to 34.19.0 by `mobile/plugins/withFirebaseBom.js` (owner's choice): RNFB 27's default BoM 35 (firebase-auth 25) needs Kotlin 2.4, Expo SDK 58 builds with Kotlin 2.2 and the first EAS build failed to compile `react-native-firebase_auth`. Unsupported override per RNFB maintainers (invertase/react-native-firebase#9418) — remove when the Expo SDK moves to Kotlin ≥ 2.4.
- 1.3 EAS project `@bansalpb/jyotish-kalash` (`2229ec0f-…`), owner set in `app.config.ts`; `GOOGLE_SERVICES_JSON` is an EAS file variable.
- 1.3 Dev API address: with `API_URL` empty in development the app calls port 5080 on the Metro host (`Constants.expoConfig.hostUri`), so a changing Wi-Fi IP needs no config change. Staging/production must set `API_URL`.
- 1.3 Brand: placeholder palette (deep saffron `#A64B0A` primary — white text passes WCAG AA, maroon `#7A1F2B`, gold `#E8B030`, cream `#FFF8EF` background); light theme only. Icon/adaptive icon/splash generated placeholders.
- 1.3 Fonts: Noto Sans (English UI) and Noto Sans Devanagari (Hindi UI), 400/500/700, embedded with the `expo-font` config plugin (no runtime loading). `AppText` picks the family from the current language; Hindi uses taller line heights. Font scaling stays on, capped at 2×.
- 1.3 Firebase: `@react-native-firebase/app` + `auth` 27.2 (modular API), `verifyPhoneNumber` with 60 s Android auto-retrieval, resend after 30 s via `forceResend`. Firebase is only used to get an ID token; the app signs out of Firebase after `POST /auth/firebase`. Firebase plugins are added only when `google-services.json` exists (development builds work without it; staging/production fail fast).
- 1.3 Tokens: `expo-secure-store` (`auth.session`: tokens + `profileComplete`). API client = `fetch` with a 20 s timeout; refreshes 30 s before access-token expiry and once on 401; concurrent refreshes share one request (refresh tokens are single use); a rejected refresh (4xx) logs out, a network failure keeps the session.
- 1.3 Navigation: Expo Router `Stack.Protected` guards. Root: `(auth)` until signed in with a complete profile, else `(app)` (tabs + stack screens). Inside `(auth)`: `language` (first launch only) → `phone` → `otp`; `profile-setup` once signed in. The phone screen has an EN/हिं switch since the language screen shows only once.
- 1.3 Language: stored on the device (AsyncStorage) and, once the profile has a name, synced to `preferredLanguage` via `PUT /me`. The device choice wins over the server value.
- 1.3 Profile setup: the user's name and gender come from the same form as their primary birth profile (label "Self"/"स्वयं"); saves `PUT /me` then `POST /me/birth-profiles`.
- 1.3 Offline: TanStack Query cache persisted to AsyncStorage (7 days, cleared on logout and on app-version change) for queries marked `meta.persist` (me, birth profiles, addresses); NetInfo drives `onlineManager`; an offline banner shows on every screen and Save buttons are disabled offline. Place search and health are not persisted.
- 1.3 Offline (checked on device 2026-12-02): forms can be filled offline, Save stays disabled until the connection returns; drafts are not queued. Writes need the server by design.
- 1.3 Forms: react-hook-form + zod 4 mirroring the API validators; zod messages are i18n keys. Server 400 field errors map onto fields with a generic translated message (API messages are English-only).
- 1.3 Addresses: state chosen from 36 states/UTs (names translated in `en.json`/`hi.json`); the API stores the English name. Address phone defaults to the user's number.
- 1.3 Birth date/time: picked with `@react-native-community/datetimepicker` (Android dialogs), stored as local `YYYY-MM-DD` / `HH:mm:ss` of the birth place, no time-zone conversion on the device.
- 1.3 Tests: `jest-expo` (Expo's Jest preset) — API client refresh logic, form schemas, phone normalisation, and an en/hi key + placeholder parity check. CI's mobile job now also runs `npm test`. TS 6 no longer loads `@types/*` automatically, so `tsconfig.json` lists `jest`; `app.config.ts` references `node`.
- 1.3 Packages (via `npx expo install`, 2026-12-01): `@react-native-firebase/app`/`auth` 27.2, `expo-dev-client`, `expo-secure-store`, `expo-localization`, `expo-font`, `expo-splash-screen`, `@expo-google-fonts/noto-sans(-devanagari)`, `@react-native-async-storage/async-storage` 2.2, `@react-native-community/netinfo` 12, `@react-native-community/datetimepicker` 9.2, `@expo/vector-icons`, i18next 27 + react-i18next 18, zustand 5, react-hook-form 7 + zod 4 + `@hookform/resolvers`, TanStack Query persist packages; dev: jest-expo, jest 30, `@types/node` 24.
- 1.1 Versions checked 2026-11-30: .NET 10 (runtime 10.0.15, SDK 10.0.404 latest), Expo SDK 58 (`expo` 58.1.0, RN 0.88.1, React 19.3.0), Vite 8.4.0.
- 1.1 Git: `main` ← `develop` ← `feature/*`; feature branches target `develop`.
- 1.1 `backend/global.json` pins SDK 10.0.300 with `rollForward: latestFeature`; `dotnet test` uses Microsoft Testing Platform (required by xUnit v3 4.x on .NET 10 SDK).
- 1.1 Tests: xUnit v3 + `Microsoft.AspNetCore.Mvc.Testing`.
- 1.1 Swagger: built-in `Microsoft.AspNetCore.OpenApi` document (`/openapi/v1.json`) + `Swashbuckle.AspNetCore.SwaggerUI` (`/swagger`), Development and Staging only.
- 1.1 `Directory.Build.props`: nullable warnings are errors; .NET analyzers on (`latest-recommended`); other warnings stay warnings.
- 1.1 API local port 5080 (`http` profile); a `lan` profile binds 0.0.0.0 for phones. HTTPS redirection is off in Development.
- 1.1 SQL Server 2022 Developer image (`linux/amd64`, Rosetta on Apple Silicon) via `docker-compose.yml`; SA password from root `.env`.
- 1.1 Node 24 LTS (`.nvmrc`), npm.
- 1.1 TypeScript 6.0.3 in both admin and mobile: create-vite now defaults to TS 7 + oxlint, but typescript-eslint supports only TS < 6.1, and Expo 58 pins ~6.0.3. Admin uses ESLint 10 (typescript-eslint strict, type-checked); mobile uses ESLint 9 via `eslint-config-expo` (the version `expo install` picks).
- 1.1 shadcn/ui: Radix primitives, Nova preset (`radix-nova`, neutral, Lucide, Geist). shadcn's own `cn` package replaces clsx + tailwind-merge.
- 1.1 Admin dev: Vite proxies `/api` → `http://localhost:5080` (no CORS needed locally); `VITE_API_BASE_URL` for deployed builds.
- 1.1 Mobile: `app.config.ts` reads `API_URL`/`APP_ENV` (`development|staging|production`) into `extra`, read at runtime via `expo-constants`. `API_URL` defaults to `http://10.0.2.2:5080` only in development and is required otherwise. Routes live in `src/app`. Package `com.jyotishkalash.app` (confirmed by owner), scheme `jyotishkalash`.
- 1.1 EAS profiles: `development` (dev client, internal), `preview` (internal APK, `APP_ENV=staging`), `production` (AAB, autoIncrement); `appVersionSource: remote`. Each uses the matching EAS environment for `API_URL`.
- 1.1 Placeholder screens keep en + hi strings in a small `strings.ts`; proper i18n comes in 1.3 (mobile) and 1.4 (admin).
- 1.2 Place search: GeoNames India populated places (549,061 rows, excluding abandoned/historical/destroyed), seeded from committed `backend/data/places-in.tsv.gz` (10.5 MB) by SqlBulkCopy into an empty `Places` table on startup. Shows district + state. Prefix search on ASCII name, ranked exact > admin seats > population. Endpoint requires a token (user or admin).
- 1.2 Integration tests: Testcontainers SQL Server 2022, one container per run (xUnit v3 assembly fixture); Firebase replaced by a fake verifier (`test:<phone>` tokens).
- 1.2 JWT: HS256 with `Jwt:SigningKey` (32+ chars) from user-secrets / Key Vault. Claims: `sub`, `token_use` (user|admin), `role`, `astrologer_id`. Inbound claim mapping off.
- 1.2 Refresh tokens: 256-bit random, stored as SHA-256 hex, rotated on use; reuse of a rotated token revokes the whole family. Logout is idempotent (204 even for unknown tokens).
- 1.2 Firebase: `FirebaseAdmin` 3.7.1, `VerifyIdTokenAsync(idToken, checkRevoked: true, ct)`; phone from the `phone_number` claim. Credentials from `Firebase:ServiceAccountJson` or Application Default Credentials. Not configured → 500 on login (logged), the rest of the API works.
- 1.2 `isNewUser` = account created by this login; extra `profileComplete` = has name + primary birth profile, so the app knows when to show profile setup even after an abandoned first attempt.
- 1.2 Blocked users: refresh and login return 403/401; `/me*` checks status on every request, so blocking is immediate there. Access tokens on other endpoints stay valid until expiry (≤15 min).
- 1.2 Application layer uses EF Core directly through `IAppDbContext` (no repository layer); controllers never touch EF.
- 1.2 Versioning by route prefix `/api/v1` (no versioning library). Every endpoint requires a token unless marked anonymous (fallback policy).
- 1.2 Validation: FluentValidation via an MVC action filter (FluentValidation.AspNetCore auto-validation is deprecated); errors keyed by camelCase field.
- 1.2 Enums stored as strings in SQL and serialized as camelCase strings in JSON. Gender values: male, female, other.
- 1.2 Soft delete only on `User` (global query filter, unique phone index filtered on `IsDeleted = 0`). Birth profiles and addresses are hard-deleted.
- 1.2 "Exactly one primary/default" enforced in services, not with filtered unique indexes (EF may update rows in an order that would trip them inside one SaveChanges).
- 1.2 Address limit 20 per user (spec gives none; birth profiles 10 per spec). Address phone: Indian mobile, stored +91XXXXXXXXXX. Pincode: 6 digits, not starting with 0.
- 1.2 Migrations: applied on startup only when `Database:MigrateOnStartup` (true in Development); deployments run them explicitly (1.12). Seeders only insert, never overwrite; admin seeds need 12+ char passwords.
- 1.2 Rate limit: `/auth/*` and `/admin/auth/*` fixed window 10/min per client IP (forwarded headers trusted for App Service).
- 1.2 Packages: EF Core 10.0.15, FluentValidation 12.2.0, Serilog.AspNetCore 10.0.0, FirebaseAdmin 3.7.1, Testcontainers.MsSql 4.17.0.
