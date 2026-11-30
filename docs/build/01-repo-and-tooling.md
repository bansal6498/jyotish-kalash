# 1.1 — Repo scaffold, tooling and CI

## Goal
An empty but runnable monorepo: the API, admin and mobile projects all build, lint and run locally, and CI checks every pull request.

## Scope
1. **Backend** (`backend/`)
   - Solution `JyotishKalash.sln` with projects Api, Application, Domain, Infrastructure, UnitTests, IntegrationTests (references as in CLAUDE.md §3).
   - .NET 10, nullable on, `Directory.Build.props` with shared settings (warnings as errors for nullable, analyzers on).
   - `GET /api/v1/health` returns `{ status, version, time }`.
   - Swagger enabled in Development and Staging.
   - `docker-compose.yml` at repo root with SQL Server for local development.
2. **Admin** (`admin/`)
   - Vite + React + TypeScript (strict), Tailwind + shadcn/ui, React Router, TanStack Query, ESLint + Prettier.
   - Single placeholder page that calls `/api/v1/health` and shows the result.
3. **Mobile** (`mobile/`)
   - Expo (latest stable SDK) with Expo Router and TypeScript (strict), ESLint + Prettier.
   - `app.config.ts` reading environment (`API_URL`, `APP_ENV`) from `.env` / EAS env.
   - App id / package name: `com.jyotishkalash.app` (confirm with owner).
   - `eas.json` with `development`, `preview`, `production` profiles.
   - Placeholder home screen that calls the health endpoint.
4. **Repo hygiene**
   - Root `.gitignore`, `.editorconfig`, `.env.example` files per project.
   - `README.md` with local setup steps for all three projects.
   - Branch convention and PR template (`.github/pull_request_template.md`).
5. **CI** (`.github/workflows/ci.yml`)
   - On pull request and push to `develop`/`main`: backend build + test, admin lint + typecheck + build, mobile lint + typecheck.
   - Separate jobs, cached dependencies.

## Out of scope
Database schema, auth, any features, Azure deployment.

## Acceptance criteria
- [ ] `docker compose up -d` starts SQL Server locally.
- [ ] `dotnet run` in Api serves `/api/v1/health` and Swagger.
- [ ] `npm run dev` in admin shows the health result.
- [ ] `npx expo start` runs the app and shows the health result on an Android device/emulator.
- [ ] CI passes on a test pull request.
- [ ] README explains setup from a fresh machine.

## Prompt
```
Read CLAUDE.md and docs/build/01-repo-and-tooling.md.
Implement sub-phase 1.1 exactly as described, on branch feature/1.1-repo-tooling.
Check the latest stable versions of .NET 10, Expo SDK and Vite before scaffolding.
Ask me before choosing anything not specified. Finish with the report described in CLAUDE.md §7
and update docs/build/PROGRESS.md.
```
