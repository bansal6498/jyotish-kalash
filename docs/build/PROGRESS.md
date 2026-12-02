# Build progress

Claude updates this file at the end of every sub-phase.

| # | Sub-phase | Status | Branch | Date | Notes |
|---|---|---|---|---|---|
| 1.1 | Repo and tooling | Merged to `develop` — Docker and device checks pending | `feature/1.1-repo-tooling` | 2026-11-30 | Merged via PR #1. See open questions. |
| 1.2 | Backend foundation | Merged to `develop` — real Firebase login not yet tested | `feature/1.2-backend-foundation` | 2026-11-30 | 52 unit + 31 integration tests pass in CI (PR #5). Merged to `main` via PR #3 before CI finished; fix in PR #5. |
| 1.3 | Mobile foundation | Code complete — not yet run on a device (no Firebase project, no Android SDK) | `feature/1.3-mobile-foundation` | 2026-12-01 | Lint, typecheck, 30 Jest tests and Android bundle export pass locally. Placeholder brand. |
| 1.4 | Admin foundation | Not started | | | |
| 1.5 | Astrology | Not started | | | |
| 1.6 | Consultations | Not started | | | |
| 1.7 | Payments | Not started | | | |
| 1.8 | Notifications | Not started | | | |
| 1.9 | Shop | Not started | | | |
| 1.10 | Pooja | Not started | | | |
| 1.11 | Hardening | Not started | | | |
| 1.12 | Infra and release | Not started | | | |

## Open questions / blockers

- **1.3 – Firebase project not created yet (blocks acceptance):** OTP login, "stays logged in" and Hindi/English end-to-end runs need the Firebase Android app (`com.jyotishkalash.app`), Phone sign-in enabled, SHA-1/SHA-256 of the signing key, `mobile/google-services.json`, and the API's `Firebase:*` secrets. Steps: README §5.1. Then build the `development` profile and run all five acceptance checks on a real phone.
- **1.3 – Not run on any device:** no Android SDK/emulator on the dev Mac and no EAS project yet (`npx eas-cli@latest init`). Verified only by lint, typecheck, unit tests and `expo export --platform android`.
- **1.3 – Brand assets are placeholders:** saffron/maroon/gold palette and a generated kalash icon/splash. Replace `src/theme/colors.ts`, the two hex values in `app.config.ts` and `assets/*.png` when the real logo/colours arrive.
- **1.3 – Play Integrity:** real (non-test) numbers on Android need the app's SHA-256 registered; release builds signed by Google Play need the Play App Signing key's fingerprints too (1.12).
- **1.2 – Integration tests run only in CI:** they use Testcontainers (SQL Server in Docker). They pass in GitHub CI; to run them locally, install Docker Desktop.
- **Branch flow:** 1.1 and 1.2 went feature → `main` → `develop`, and PR #3 was merged before CI finished. CLAUDE.md §9 says feature → `develop` (staging) → `main` (production). From 1.3: open PRs into `develop`, merge only when CI is green (consider GitHub branch protection requiring the CI checks).
- **1.2 – Firebase not connected yet:** acceptance "Firebase ID token from a test phone number logs in" needs the Firebase project id + service-account key in user-secrets, a test phone number (Authentication > Sign-in method > Phone > Phone numbers for testing), and a client to get the ID token (the app in 1.3). Token verification itself is covered by integration tests with a fake verifier.
- **1.2 – Astrologer name:** seeded as "Astrologer" / "ज्योतिषी" unless `Seed:Astrologer:*` is set; real names/bio come with the admin profile screen (1.4).
- **1.2 – GeoNames attribution:** CC BY 4.0 requires crediting GeoNames; add it to the app's About screen (1.3) and Play Store listing.
- **1.1 – Docker not installed** on the dev Mac: `docker compose up -d` (SQL Server 2022) has not been run yet. Install Docker Desktop and enable Rosetta.
- **1.1 – No Android emulator/device run yet:** the Android bundle compiles (`expo export`), but the health screen hasn't been seen on a device. Run `npx expo start` with Expo Go or an emulator.
- **1.1 – Node 24:** CI and `.nvmrc` use Node 24 LTS; the dev Mac still has Node 22.20 (it works, but install 24 to match).

## Decisions made during build

- 1.3 Firebase Android BoM pinned to 34.19.0 by `mobile/plugins/withFirebaseBom.js` (owner's choice): RNFB 27's default BoM 35 (firebase-auth 25) needs Kotlin 2.4, Expo SDK 58 builds with Kotlin 2.2 and the first EAS build failed to compile `react-native-firebase_auth`. Unsupported override per RNFB maintainers (invertase/react-native-firebase#9418) — remove when the Expo SDK moves to Kotlin ≥ 2.4.
- 1.3 EAS project `@bansalpb/jyotish-kalash` (`2229ec0f-…`), owner set in `app.config.ts`; `GOOGLE_SERVICES_JSON` is an EAS file variable.
- 1.3 Brand: placeholder palette (deep saffron `#A64B0A` primary — white text passes WCAG AA, maroon `#7A1F2B`, gold `#E8B030`, cream `#FFF8EF` background); light theme only. Icon/adaptive icon/splash generated placeholders.
- 1.3 Fonts: Noto Sans (English UI) and Noto Sans Devanagari (Hindi UI), 400/500/700, embedded with the `expo-font` config plugin (no runtime loading). `AppText` picks the family from the current language; Hindi uses taller line heights. Font scaling stays on, capped at 2×.
- 1.3 Firebase: `@react-native-firebase/app` + `auth` 27.2 (modular API), `verifyPhoneNumber` with 60 s Android auto-retrieval, resend after 30 s via `forceResend`. Firebase is only used to get an ID token; the app signs out of Firebase after `POST /auth/firebase`. Firebase plugins are added only when `google-services.json` exists (development builds work without it; staging/production fail fast).
- 1.3 Tokens: `expo-secure-store` (`auth.session`: tokens + `profileComplete`). API client = `fetch` with a 20 s timeout; refreshes 30 s before access-token expiry and once on 401; concurrent refreshes share one request (refresh tokens are single use); a rejected refresh (4xx) logs out, a network failure keeps the session.
- 1.3 Navigation: Expo Router `Stack.Protected` guards. Root: `(auth)` until signed in with a complete profile, else `(app)` (tabs + stack screens). Inside `(auth)`: `language` (first launch only) → `phone` → `otp`; `profile-setup` once signed in. The phone screen has an EN/हिं switch since the language screen shows only once.
- 1.3 Language: stored on the device (AsyncStorage) and, once the profile has a name, synced to `preferredLanguage` via `PUT /me`. The device choice wins over the server value.
- 1.3 Profile setup: the user's name and gender come from the same form as their primary birth profile (label "Self"/"स्वयं"); saves `PUT /me` then `POST /me/birth-profiles`.
- 1.3 Offline: TanStack Query cache persisted to AsyncStorage (7 days, cleared on logout and on app-version change) for queries marked `meta.persist` (me, birth profiles, addresses); NetInfo drives `onlineManager`; an offline banner shows on every screen and Save buttons are disabled offline. Place search and health are not persisted.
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
