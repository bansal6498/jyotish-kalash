# 1.2 — Backend foundation: database, auth, users

## Goal
A secure API with the database in place, phone-OTP login through Firebase, our own JWT sessions, user profiles with birth profiles and addresses, and admin roles.

## Scope
1. **Cross-cutting**
   - EF Core `AppDbContext`, SQL Server, migrations; `CreatedAt/UpdatedAt` set automatically; soft delete where noted.
   - Serilog (console + Application Insights later), correlation id per request.
   - Global exception handling → RFC 7807 problem details; FluentValidation pipeline.
   - API versioning `/api/v1`, CORS for admin origin, rate limiting on `/auth/*`.
   - Options pattern for settings; secrets via user-secrets locally.
2. **Entities** (Domain)
   - `User` (Id, PhoneNumber E.164, Name, Email?, Gender?, PreferredLanguage `en|hi`, Status, LastLoginAt, IsDeleted)
   - `BirthProfile` (Id, UserId, Label e.g. Self/Spouse, Name, Gender, BirthDateLocal, BirthTimeLocal, TimeUnknown flag, PlaceName, Latitude, Longitude, TimeZoneId, IsPrimary)
   - `Address` (Id, UserId, Name, Phone, Line1, Line2, City, State, Pincode, Landmark?, IsDefault)
   - `Astrologer` (Id, DisplayNameEn/Hi, BioEn/Hi, PhotoUrl, Languages, IsActive) — seed one astrologer
   - `AdminUser` (Id, Name, Email, Role `Owner|Astrologer`, AstrologerId?, PasswordHash, IsActive)
   - `RefreshToken` (Id, OwnerType User/Admin, OwnerId, TokenHash, ExpiresAt, RevokedAt, ReplacedById)
   - `AuditLog` (Id, ActorType, ActorId, Action, EntityType, EntityId, DataJson, CreatedAt)
3. **User auth**
   - `POST /auth/firebase` — body: Firebase ID token. Verify with Firebase Admin SDK, extract phone number, create user if new, return access + refresh token and `isNewUser`.
   - `POST /auth/refresh` — rotate refresh token. `POST /auth/logout` — revoke.
4. **Admin auth**
   - `POST /admin/auth/login` (email + password, hashed with ASP.NET Identity `PasswordHasher`), refresh, logout.
   - Seed owner + astrologer admin accounts from configuration on first run (no hard-coded passwords).
   - Policies: `UserOnly`, `AdminAny`, `OwnerOnly`.
5. **User endpoints** (`/me`)
   - `GET/PUT /me` (name, email, gender, language)
   - CRUD `/me/birth-profiles` (max 10), exactly one `IsPrimary`
   - CRUD `/me/addresses`, exactly one `IsDefault`
6. **Place search**
   - `GET /places/search?q=` returning name, state, country, lat, long, IANA time zone. Choose a geocoding source (e.g. Azure Maps or an Indian cities dataset seeded in DB) — **propose options and ask before choosing**.
7. **Admin endpoints**
   - `GET /admin/users` (search by phone/name, paged), `GET /admin/users/{id}`, `POST /admin/users/{id}/block|unblock`.
8. **Tests**
   - Unit: refresh token rotation, birth profile primary rule, validators.
   - Integration: auth flow with a fake Firebase verifier, `/me` CRUD, admin role checks.

## Out of scope
Astrology, bookings, payments, notifications.

## Acceptance criteria
- [ ] Fresh database created by migrations; seed creates one astrologer and admin accounts from config.
- [ ] A Firebase ID token from a test phone number logs in and returns tokens; refresh rotates; logout revokes.
- [ ] Admin login works; admin endpoints reject user tokens (403).
- [ ] Validation errors return problem details with field errors.
- [ ] All tests pass in CI.

## Prompt
```
Read CLAUDE.md and docs/build/02-backend-foundation.md.
Implement sub-phase 1.2 on branch feature/1.2-backend-foundation.
Read the current Firebase Admin SDK for .NET docs before writing token verification.
For place search, propose 2–3 options with cost and accuracy and wait for my choice.
Finish with the report from CLAUDE.md §7 and update docs/build/PROGRESS.md.
```
