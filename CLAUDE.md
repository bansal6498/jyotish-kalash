# CLAUDE.md — Jyotish Kalash

Standing instructions for Claude when working in this repository. Read this file fully before every task.
The build is split into sub-phases in `docs/build/`. Work on **one sub-phase at a time**, only the one you are asked to do.

---

## 1. Product

**Jyotish Kalash** is a Vedic astrology app for one astrologer's brand (Phase 1), designed to support many astrologers later.

Phase 1 delivers:
- Android app (React Native / Expo), Hindi + English
- Web admin panel for the astrologer and the owner
- .NET API on Azure

Phase 1 features:
- Phone OTP login, user profile, multiple birth profiles (self, family)
- Kundli: D1, D9 and other vargas, planets, nakshatra/pada, Vimshottari Dasha, Manglik — **via VedAstro**
- Kundli matching (Ashtakoota Guna Milan, 36 points)
- Daily horoscope (12 signs, written/edited in admin) and daily Panchang
- Consultations: **slot booking only**, fixed price per session, audio or video. The session happens on **Google Meet**; admin pastes the Meet link into the booking
- Shop: gemstones, Rudraksha/malas, yantras, puja essentials; cart, checkout with saved address, order tracking
- Pooja: booking, part/pending payments, rebooking, certificate download
- Payments via **Razorpay**; push notifications via **Firebase Cloud Messaging**

**Not in Phase 1** (do not build unless a sub-phase says so): academy/courses, live chat or per-minute calls, festival calendar, numerology, muhurat, pooja live streams/recordings, our own astrology engine.

## 2. Tech stack (fixed — do not substitute)

| Layer | Choice |
|---|---|
| Mobile | React Native + Expo (latest stable SDK), Expo Router, TypeScript (strict), EAS Build |
| Mobile libs | TanStack Query (server state), Zustand (small client state), react-hook-form + zod, i18next / react-i18next, expo-secure-store, @react-native-firebase/auth + messaging, react-native-razorpay |
| Admin | React + Vite + TypeScript, TanStack Query, React Router, a component library (shadcn/ui + Tailwind) |
| API | .NET 10 Web API (controllers), EF Core with SQL Server provider, FluentValidation, Serilog, Swagger/OpenAPI |
| Data | Azure SQL, Azure Blob Storage (+ CDN), Azure Key Vault, Application Insights |
| Auth | Firebase phone auth on device → API verifies Firebase ID token → API issues its own JWT (access + refresh) |
| Astrology | VedAstro API, **only** through `IAstrologyProvider` in the API |
| Payments | Razorpay Orders API, checkout in app, signature verification + webhooks on server |
| Hosting | Azure App Service (Linux) for API, Azure Static Web Apps for admin, Central India region |
| CI/CD | GitHub Actions; EAS for Android builds |

Before adding any package, check the latest stable version and its compatibility with the current Expo SDK / .NET version. Use `npx expo install` for Expo-managed packages.

## 3. Repository layout

```
/
├── CLAUDE.md
├── backend/
│   ├── JyotishKalash.sln
│   ├── src/
│   │   ├── JyotishKalash.Api/            # controllers, auth, middleware, Program.cs
│   │   ├── JyotishKalash.Application/    # services, DTOs, validators, interfaces
│   │   ├── JyotishKalash.Domain/         # entities, enums, domain rules
│   │   └── JyotishKalash.Infrastructure/ # EF Core, VedAstro, Razorpay, Firebase, Blob, email
│   └── tests/
│       ├── JyotishKalash.UnitTests/
│       └── JyotishKalash.IntegrationTests/
├── mobile/                               # Expo app
├── admin/                                # Vite React admin
├── infra/                                # Bicep templates + scripts
├── docs/
│   ├── build/                            # sub-phase prompts (this plan)
│   ├── api/                              # API notes
│   └── store/                            # Play Store listing, policies
└── .github/workflows/
```

## 4. Architecture rules

1. **Apps never call VedAstro, Razorpay secrets, or the database directly.** Everything goes through our API.
2. **Astrology isolation:** all astrology calls go through `IAstrologyProvider` (implemented by `VedAstroProvider`). Store results in our DB in **our own DTO shape** plus the raw response and the settings used (ayanamsa, node type). Phase 2 will add `OwnEngineProvider` with no app changes.
3. **Multi-astrologer ready:** every price, slot, booking, availability rule and horoscope references `AstrologerId`, even though there is one astrologer now.
4. **Money:** amounts stored as integers in paise (`long AmountPaise`), currency `INR`. A payment is successful only after server-side Razorpay signature check or a verified webhook — never because the app says so. Webhook handling must be idempotent.
5. **Time:** store UTC (`DateTimeOffset`) in the DB; show in IST to users. Birth times are stored as local date-time + IANA time zone + lat/long.
6. **Layering:** Controllers are thin → Application services → Infrastructure. No EF Core in controllers.
7. **API style:** REST, `/api/v1/...`, JSON camelCase, RFC 7807 problem details for errors, pagination `?page=&pageSize=`. Admin endpoints under `/api/v1/admin/...` and require role `Owner` or `Astrologer`.
8. **i18n:** no hard-coded user-facing strings in mobile or admin. Mobile has `en` and `hi` resource files. Content from admin (horoscopes, products, poojas) has Hindi and English fields.

## 5. Security and privacy (non-negotiable)

- No secrets in code or committed config. Local: `dotnet user-secrets` and `.env` (git-ignored, with `.env.example`). Cloud: Key Vault / GitHub Secrets.
- Access token 15 min, refresh token 30 days, rotated on use, stored hashed. Mobile stores tokens in `expo-secure-store` only.
- Rate-limit auth and OTP-related endpoints.
- Validate every request (FluentValidation). Never trust client prices — always price on the server.
- Every admin change and every refund is written to `AuditLog`.
- Personal data (phone, birth details, addresses) is deleted or anonymised on account deletion.
- Log no phone numbers, tokens or payment details.

## 6. Code conventions

- C#: nullable enabled, file-scoped namespaces, async all the way, `CancellationToken` on every async API, records for DTOs.
- TypeScript: `strict: true`, no `any`, ESLint + Prettier, absolute imports via `@/`.
- EF Core migrations for every schema change, named clearly (`AddBookings`). Never edit an applied migration.
- Tests: unit tests for business rules (pricing, slot generation, booking holds, refunds, Guna Milan mapping); integration tests for API endpoints using a test database.
- Small, focused commits with clear messages. One feature branch per sub-phase: `feature/<subphase-id>-<short-name>`.

## 7. How to work on a sub-phase

1. Read this file and the sub-phase file in `docs/build/`.
2. Check what already exists in the repo; do not rebuild finished work.
3. If anything in the sub-phase is unclear or conflicts with this file, **ask before coding**.
4. For any external service (VedAstro, Razorpay, Firebase, Expo, Azure), **read its current official documentation** before writing integration code. Do not guess endpoint names, parameters or response shapes.
5. Build the backend first, then admin, then mobile, for each feature.
6. Run builds, linters and tests. Fix failures before finishing.
7. Finish with a short report: what was built, how to run/test it, what is left or blocked, and any decisions made. Update `docs/build/PROGRESS.md`.

## 8. Definition of done (every sub-phase)

- Builds pass: `dotnet build`, `dotnet test`, `npm run lint` and `npm run typecheck` in `mobile/` and `admin/`.
- Every acceptance criterion in the sub-phase file is met and checked.
- New endpoints appear in Swagger with request/response examples.
- New strings exist in both `en` and `hi`.
- No secrets committed; `.env.example` updated.
- `docs/build/PROGRESS.md` updated.

## 9. Environments

| | Local | Staging | Production |
|---|---|---|---|
| Branch | feature/* | `develop` | `main` |
| Razorpay | test keys | test keys | live keys |
| Database | local SQL Server (Docker) | Azure SQL (staging) | Azure SQL (prod) |
| App build | Expo dev client | EAS preview build | EAS production → Play Console |

## 10. Key decisions log

| Decision | Choice |
|---|---|
| Astrology engine | VedAstro paid tier behind `IAstrologyProvider` (Phase 1); own Swiss Ephemeris engine (Phase 2) |
| Ayanamsa / nodes | Lahiri, mean node, true sidereal solar year for Vimshottari (astrologer confirmed 2026-12-02); keep configurable |
| Matching | North Indian Ashtakoota, raw 36-point score; Nadi/Bhakoot cancellations shown separately, points not restored; Manglik outside the score |
| Consultation format | Slot booking, fixed price, audio/video on Google Meet |
| Payments | Razorpay |
| Login | Phone OTP (Firebase phone auth) |
| Platforms | Android first; iOS kept buildable from 2026-12-04 so an App Store release later needs little rework |
| Languages | Hindi + English |
| Admin users | Astrologer + owner |
| Play Store | Organization account under the company |
| Budget | ~₹8–12k / month running cost |
