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

## Endpoints (1.4)

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/app-config` | anonymous | support contact, links, maintenance, `minAppVersion`; `Cache-Control: max-age=60` |
| GET | `/admin/me` | admin | signed-in admin; 401 once deactivated |
| GET / PUT | `/admin/astrologer` | admin | astrologer admins get their own; the owner gets the (single) astrologer. `photoUrl` must come from `/admin/uploads` |
| POST | `/admin/uploads` | admin | multipart field `file`; JPEG/PNG/WebP ≤ 5 MB (413/415 otherwise). Decoded, EXIF-rotated, longest side ≤ 1600 px, re-encoded as JPEG (metadata stripped) → `{ url, contentType, width, height, sizeBytes }` |
| GET / PUT | `/admin/settings` | owner | phones normalised to +91XXXXXXXXXX; links must be https; messages required (en + hi) while maintenance is on |
| GET / POST | `/admin/accounts` | owner | admin logins; astrologer admins are linked to the astrologer; 409 on duplicate email |
| POST | `/admin/accounts/{id}/deactivate` · `/activate` | owner | deactivating revokes their sessions; you cannot deactivate yourself |
| POST | `/admin/accounts/{id}/reset-password` | owner | `{ password }` (12–128 chars); revokes their sessions |
| GET | `/admin/audit?action=&entityType=&entityId=&actorId=&from=&to=&page=&pageSize=` | owner | newest first, with admin names |
| GET | `/admin/audit/filters` | owner | distinct actions and entity types |
| GET | `/admin/users/{id}` | admin | now also returns `addresses` (replaces `addressCount`) |

Audited actions: `admin.login`, `user.block`, `user.unblock`, `astrologer.update` and `settings.update` (with
before/after values), `upload.create`, `admin.create`, `admin.deactivate`, `admin.activate`, `admin.reset_password`
(the password is never logged).

Files live in the Blob container `Storage:Container` (default `media`) under `images/yyyy/MM/<id>.jpg`, served with
`Cache-Control: public, max-age=31536000, immutable`. `Storage:PublicBaseUrl` switches URLs to a CDN.
