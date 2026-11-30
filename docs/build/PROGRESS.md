# Build progress

Claude updates this file at the end of every sub-phase.

| # | Sub-phase | Status | Branch | Date | Notes |
|---|---|---|---|---|---|
| 1.1 | Repo and tooling | Done locally — Docker, emulator and CI checks pending | `feature/1.1-repo-tooling` | 2026-11-30 | API/admin/mobile build, lint, typecheck, test locally. See open questions. |
| 1.2 | Backend foundation | Not started | | | |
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
