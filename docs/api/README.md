# API notes

Base path `/api/v1`. JSON is camelCase; enums are lower-camel strings (`"hi"`, `"female"`, `"owner"`).
Errors are RFC 7807 problem details with a stable `code`, plus `traceId` and `correlationId`
(also returned as the `X-Correlation-Id` header; send your own to trace a request end to end).
Validation errors (400) carry `errors: { "<field>": ["message"] }`.

Swagger UI (Development/Staging): `/swagger`. Full schemas and examples live there; this page is the map.

## Auth model

| Who | Sign-in | Access token | Refresh token |
|---|---|---|---|
| App user | Firebase phone OTP on device → `POST /auth/firebase` with the Firebase ID token | JWT, 15 min, `token_use=user` | 30 days, single use, rotated on refresh |
| Admin | `POST /admin/auth/login` (email + password) | JWT, 15 min, `token_use=admin`, `role=Owner|Astrologer` | same |

- Reusing an already-rotated refresh token revokes the whole chain (theft detection); the client must sign in again.
- Blocking a user revokes all their refresh tokens; their remaining access token is refused by `/me*` immediately.
- `/auth/*` and `/admin/auth/*` are rate limited per IP (default 10 requests/minute → 429).

Policies: `UserOnly` (`/me*`), `AdminAny` (`/admin/users*`), `OwnerOnly` (owner-only admin actions from 1.4),
any signed-in token (`/places/search`). Every endpoint requires a token unless it is listed as anonymous below.

## Endpoints (1.2)

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/health` | anonymous | status, version, time |
| POST | `/auth/firebase` | anonymous | `{ idToken }` → tokens, `isNewUser`, `profileComplete` |
| POST | `/auth/refresh` | anonymous | `{ refreshToken }` → new tokens |
| POST | `/auth/logout` | anonymous | `{ refreshToken }` → 204 |
| POST | `/admin/auth/login` | anonymous | `{ email, password }` → tokens + admin |
| POST | `/admin/auth/refresh` | anonymous | rotate admin refresh token |
| POST | `/admin/auth/logout` | anonymous | revoke admin refresh token |
| GET / PUT | `/me` | user | name, email, gender, preferredLanguage |
| GET / POST | `/me/birth-profiles` | user | max 10; first is primary; `isPrimary: true` moves the flag |
| GET / PUT / DELETE | `/me/birth-profiles/{id}` | user | deleting the primary promotes the oldest remaining |
| GET / POST | `/me/addresses` | user | max 20; first is default; `isDefault: true` moves the flag |
| GET / PUT / DELETE | `/me/addresses/{id}` | user | phone normalised to +91XXXXXXXXXX |
| GET | `/places/search?q=&limit=` | user or admin | prefix search, `q=kanpur, uttar` narrows by district/state |
| GET | `/admin/users?search=&page=&pageSize=` | admin | search by phone digits or name |
| GET | `/admin/users/{id}` | admin | with birth profiles |
| POST | `/admin/users/{id}/block` · `/unblock` | admin | audited in `AuditLogs` |

## Birth data

Birth date and time are stored as the **local** wall-clock values plus the IANA time zone and lat/long of the
birth place (CLAUDE.md §4.5). `timeUnknown: true` stores no time. Place search returns the time zone to save.
