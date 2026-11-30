# Build progress

Claude updates this file at the end of every sub-phase.

| # | Sub-phase | Status | Branch | Date | Notes |
|---|---|---|---|---|---|
| 1.1 | Repo and tooling | Merged to `develop` — Docker and device checks pending | `feature/1.1-repo-tooling` | 2026-11-30 | Merged via PR #1. See open questions. |
| 1.2 | Backend foundation | CI green — real Firebase login not yet tested | `feature/1.2-backend-foundation` | 2026-11-30 | 52 unit + 31 integration tests pass in CI (PR #5). Merged to `main` via PR #3 before CI finished; fix in PR #5. |
| 1.3 | Mobile foundation | Not started | | | |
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

- **1.2 – Integration tests run only in CI:** they use Testcontainers (SQL Server in Docker). They pass in GitHub CI; to run them locally, install Docker Desktop.
- **Branch flow:** 1.1 and 1.2 went feature → `main` → `develop`, and PR #3 was merged before CI finished. CLAUDE.md §9 says feature → `develop` (staging) → `main` (production). From 1.3: open PRs into `develop`, merge only when CI is green (consider GitHub branch protection requiring the CI checks).
- **1.2 – Firebase not connected yet:** acceptance "Firebase ID token from a test phone number logs in" needs the Firebase project id + service-account key in user-secrets, a test phone number (Authentication > Sign-in method > Phone > Phone numbers for testing), and a client to get the ID token (the app in 1.3). Token verification itself is covered by integration tests with a fake verifier.
- **1.2 – Astrologer name:** seeded as "Astrologer" / "ज्योतिषी" unless `Seed:Astrologer:*` is set; real names/bio come with the admin profile screen (1.4).
- **1.2 – GeoNames attribution:** CC BY 4.0 requires crediting GeoNames; add it to the app's About screen (1.3) and Play Store listing.
- **1.1 – Docker not installed** on the dev Mac: `docker compose up -d` (SQL Server 2022) has not been run yet. Install Docker Desktop and enable Rosetta.
- **1.1 – No Android emulator/device run yet:** the Android bundle compiles (`expo export`), but the health screen hasn't been seen on a device. Run `npx expo start` with Expo Go or an emulator.
- **1.1 – CI not run:** there's no GitHub remote yet. Push `main`, `develop` and `feature/1.1-repo-tooling`, then open a PR into `develop`.
- **1.1 – Node 24:** CI and `.nvmrc` use Node 24 LTS; the dev Mac still has Node 22.20 (it works, but install 24 to match).
- **Before 1.3 – `expo-dev-client`:** `eas.json` `development` uses `developmentClient: true`; install `expo-dev-client` when the first native module (Firebase) lands. Until then `npx expo start` targets Expo Go.

## Decisions made during build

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
