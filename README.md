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

## 2. Start SQL Server and Azurite (Docker)

```bash
cp .env.example .env          # then set MSSQL_SA_PASSWORD (8+ chars, upper/lower/digit/symbol)
docker compose up -d
docker compose ps             # sqlserver should become "healthy" after ~30 s
```

The API creates the `JyotishKalash` database and applies migrations on startup in Development.

Azurite (the Azure Storage emulator, Blob only) listens on <http://127.0.0.1:10000/devstoreaccount1>. In Development
the API uses `UseDevelopmentStorage=true` and creates the public `media` container on the first upload, so
uploaded images open at `http://127.0.0.1:10000/devstoreaccount1/media/images/…`. No secret is needed.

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

**Place data:** `backend/data/places-in.tsv.gz` (every Indian place) and `backend/data/places-world.tsv.gz` (places of 1000+ people elsewhere) are built from [GeoNames](https://www.geonames.org) (CC BY 4.0, attribution required in the app's About screen) by `backend/data/build_places.py`. On start-up the API loads each file it has not loaded yet.

## 4. Run the admin panel

```bash
cd admin
cp .env.example .env.local    # optional; defaults work for local dev
npm install
npm run dev                   # http://localhost:5173
```

Vite proxies `/api` to `http://localhost:5080` (override with `API_PROXY_TARGET`), so the API must be running.
Sign in with an admin account seeded from your user-secrets (`Seed:Admins:*`); the owner adds more admins under
**Admin users**.

- Sidebar items are role-aware: the astrologer does not see Settings, Admin users or Audit log (the API returns 403
  for those endpoints too). Horoscopes, Consultations, Shop, Pooja and Payments are greyed out until their sub-phase.
- English and Hindi: switch in the user menu (top right) or on the login page. Strings live in
  `admin/src/i18n/locales/{en,hi}.json`; `npm run lint` fails if the two files differ in keys or placeholders.
- Sessions: the access token stays in memory; the refresh token is kept in `localStorage` so a reload stays signed in.

Scripts: `npm run lint`, `npm run typecheck`, `npm run format`, `npm run build`.

## 5. Run the mobile app

Phone login uses native Firebase (`@react-native-firebase/auth`), so the app runs in a **development build**,
not Expo Go. Everything except login also works in a development build made without Firebase config.

```bash
cd mobile
cp .env.example .env.local    # optional; see below
npm install
npm test                      # unit tests (Jest, no device needed)
```

### 5.1 One-time Firebase setup (phone OTP)

1. In the [Firebase console](https://console.firebase.google.com), open the project whose id is in the API's
   `Firebase:ProjectId` secret, then **Add app → Android** with package name `com.jyotishkalash.app`.
2. **Authentication → Sign-in method → Phone → Enable.** For testing without SMS, add numbers under
   *Phone numbers for testing* (e.g. `+91 99999 00001` with code `123456`).
3. Add the **SHA-1 and SHA-256** fingerprints of the key that signs your build (Project settings → Your apps):
   - EAS builds: `npx eas-cli@latest credentials -p android` shows them.
   - Local `npx expo run:android`: `keytool -list -v -keystore android/app/debug.keystore -alias androiddebugkey -storepass android -keypass android`.
4. Download `google-services.json` into `mobile/google-services.json` (git-ignored; never commit it).
   For EAS Build, upload it as a **file** environment variable named `GOOGLE_SERVICES_JSON` with visibility
   *sensitive* (not *secret*, which `app.config.ts` cannot read).

`app.config.ts` adds the Firebase config plugins only when the file exists. Staging and production builds fail
without it; development builds without it show "Phone login is not available in this build".

### 5.2 Build and run

```bash
npx expo run:android          # local build: needs Android Studio + an emulator or a USB phone
# or, in the cloud (after `npx eas-cli@latest init`):
npx eas-cli@latest build --profile development --platform android
npx expo start                # then open the installed development build
```

Rebuild the development build after adding a package with native code or changing `app.config.ts` plugins.

- **API address in development:** leave `API_URL` empty. The app calls port 5080 on the computer running `npx expo start`, so it keeps working when your Wi-Fi IP changes.
- **Real phone:** run the API with the `lan` profile and keep phone + computer on the same Wi-Fi (no VPN, no guest network).

`app.config.ts` reads `API_URL`, `APP_ENV` (`development` | `staging` | `production`) and `GOOGLE_SERVICES_JSON` from `.env*` files locally and from `eas.json` / EAS environment variables on EAS Build. `API_URL`/`APP_ENV` are bundled into the app, so never put secrets there.

### 5.3 Code layout

```
src/app/(auth)/       language → phone → otp → profile-setup (guarded with Stack.Protected)
src/app/(app)/        (tabs) Home, Kundli, Consult, Shop, Profile + settings, about, edit-profile,
                      birth-profiles/, addresses/
src/components/       design system: AppText, Button, TextField, Card, ListItem, Screen, Header,
                      Loading/Error/Empty states, Toast, form fields
src/theme/            colours, spacing, typography (Noto Sans / Noto Sans Devanagari)
src/i18n/locales/     en.json, hi.json (every visible string)
src/lib/              API client (token refresh), secure token store, offline query cache
src/features/         API hooks, schemas and forms per feature
```

Brand colours and the icon/splash art are placeholders: change `src/theme/colors.ts`, the two hex values at
the top of `app.config.ts`, and the PNGs in `assets/`.

Scripts: `npm run lint`, `npm run typecheck`, `npm test`, `npm run format`, `npm run doctor`.

Add packages with `npx expo install <pkg>` so versions match the Expo SDK.

EAS profiles (`eas.json`): `development` (dev client, internal), `preview` (internal APK, `APP_ENV=staging`), `production` (store AAB).

## 6. Branches and pull requests

| Branch | Purpose |
|---|---|
| `main` | Production |
| `develop` | Staging; PRs target this |
| `feature/<subphase-id>-<short-name>` | One per sub-phase, e.g. `feature/1.1-repo-tooling` |

Every PR uses `.github/pull_request_template.md`. CI (`.github/workflows/ci.yml`) runs on every pull request and on pushes to `develop`/`main`:

- **backend:** `dotnet build` + `dotnet test`
- **admin:** lint, typecheck, format check, build
- **mobile:** lint, typecheck, format check, unit tests
