# Jyotish Kalash

Vedic astrology app: Android app (Expo), web admin (Vite + React) and .NET 10 API.
Product scope, stack and rules live in [CLAUDE.md](CLAUDE.md); the build plan is in [docs/build](docs/build/README.md).

```
backend/   .NET 10 Web API (Api, Application, Domain, Infrastructure + tests)
admin/     Vite + React + TypeScript admin panel
mobile/    Expo (SDK 58) + Expo Router Android app
infra/     Bicep templates + scripts (from 1.12)
docs/      build plan, API notes, store listing
```

## 1. Install prerequisites (fresh machine)

| Tool | Version | Notes |
|---|---|---|
| Git | any recent | |
| .NET SDK | 10.0.300 or newer 10.0.x | `backend/global.json` rolls forward to the latest 10.0 feature band |
| Node.js | 24 LTS | `.nvmrc` → `nvm install && nvm use` (or `fnm use`) |
| Docker Desktop | latest | Apple Silicon: turn on *Settings → General → Use Rosetta for x86_64/amd64 emulation* (the SQL Server image is amd64-only) |
| Android Studio | latest | Only for the Android emulator. Alternatively use a real phone with **Expo Go** |

Check:

```bash
dotnet --version && node --version && docker --version
```

## 2. Start SQL Server (Docker)

```bash
cp .env.example .env          # then set MSSQL_SA_PASSWORD (8+ chars, upper/lower/digit/symbol)
docker compose up -d
docker compose ps             # sqlserver should become "healthy" after ~30 s
```

The API creates the `JyotishKalash` database and applies migrations on startup in Development.

## 3. Run the API

**One-time secrets** (stored outside the repo by `dotnet user-secrets`; full list in `backend/.env.example`):

```bash
cd backend/src/JyotishKalash.Api
dotnet user-secrets set "ConnectionStrings:Default" "Server=localhost,1433;Database=JyotishKalash;User Id=sa;Password=<MSSQL_SA_PASSWORD>;TrustServerCertificate=True"
dotnet user-secrets set "Jwt:SigningKey" "$(openssl rand -base64 48)"
dotnet user-secrets set "Firebase:ProjectId" "<firebase-project-id>"
dotnet user-secrets set "Firebase:ServiceAccountJson" "$(cat ~/Downloads/<service-account-key>.json)"
dotnet user-secrets set "Seed:Admins:0:Email" "<owner-email>"
dotnet user-secrets set "Seed:Admins:0:Password" "<12+ character password>"
dotnet user-secrets set "Seed:Admins:0:Role" "Owner"
```

**Run:**

```bash
cd backend
dotnet build
dotnet test                                  # integration tests need Docker running (Testcontainers)
dotnet run --project src/JyotishKalash.Api
```

The first start migrates the database, seeds the astrologer and the admin accounts from your secrets, and
bulk-loads ~549k Indian places for place search (about a minute, once).

- Health: <http://localhost:5080/api/v1/health> → `{ "status": "ok", "version": "0.1.0", "time": "…" }`
- Swagger UI: <http://localhost:5080/swagger> (Development and Staging only). Click **Authorize** and paste an access token.
- OpenAPI JSON: <http://localhost:5080/openapi/v1.json>
- Endpoint overview: [docs/api/README.md](docs/api/README.md)

To reach the API from a phone on your Wi-Fi, use the `lan` profile (binds to all interfaces):

```bash
dotnet run --project src/JyotishKalash.Api --launch-profile lan
```

Never put secrets in `appsettings*.json`.

**Schema changes:** add an EF Core migration from `backend/`, named after the change:

```bash
dotnet ef migrations add AddBookings --project src/JyotishKalash.Infrastructure --startup-project src/JyotishKalash.Api --output-dir Persistence/Migrations
```

**Place data:** `backend/data/places-in.tsv.gz` is built from [GeoNames](https://www.geonames.org) (CC BY 4.0, attribution required in the app's About screen) by `backend/data/build_places.py`.

## 4. Run the admin panel

```bash
cd admin
cp .env.example .env.local    # optional; defaults work for local dev
npm install
npm run dev                   # http://localhost:5173
```

The page calls `/api/v1/health`; Vite proxies `/api` to `http://localhost:5080`, so the API must be running.

Scripts: `npm run lint`, `npm run typecheck`, `npm run format`, `npm run build`.

## 5. Run the mobile app

```bash
cd mobile
cp .env.example .env.local    # optional; see below
npm install
npx expo start
```

Then press `a` to open it on a running Android emulator, or scan the QR code with **Expo Go** on an Android phone.

- **Emulator:** default `API_URL` is `http://10.0.2.2:5080` (the emulator's alias for your computer). Nothing to set.
- **Real phone:** set `API_URL=http://<your-computer-LAN-IP>:5080` in `mobile/.env.local`, run the API with the `lan` profile, and keep phone + computer on the same Wi-Fi.

`app.config.ts` reads `API_URL` and `APP_ENV` (`development` | `staging` | `production`) from `.env*` files locally and from `eas.json` / EAS environment variables on EAS Build. Values are bundled into the app, so never put secrets there.

Scripts: `npm run lint`, `npm run typecheck`, `npm run format`, `npm run doctor`.

Add packages with `npx expo install <pkg>` so versions match the Expo SDK.

EAS profiles (`eas.json`): `development` (dev client, internal), `preview` (internal APK, `APP_ENV=staging`), `production` (store AAB). EAS setup (`eas init`, project id) happens in a later sub-phase.

## 6. Branches and pull requests

| Branch | Purpose |
|---|---|
| `main` | Production |
| `develop` | Staging; PRs target this |
| `feature/<subphase-id>-<short-name>` | One per sub-phase, e.g. `feature/1.1-repo-tooling` |

Every PR uses `.github/pull_request_template.md`. CI (`.github/workflows/ci.yml`) runs on every pull request and on pushes to `develop`/`main`:

- **backend:** `dotnet build` + `dotnet test`
- **admin:** lint, typecheck, format check, build
- **mobile:** lint, typecheck, format check
