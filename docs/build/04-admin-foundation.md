# 1.4 — Admin foundation

## Goal
A web admin where the owner and the astrologer log in, see a dashboard shell, manage users, the astrologer profile and app settings.

## Scope
1. Login page (email + password), token refresh, logout, protected routes, role-aware menu.
2. Layout: sidebar (Dashboard, Users, Astrologer, Horoscopes, Consultations, Shop, Pooja, Payments, Settings — later items disabled until built), header with user menu, responsive down to tablet width.
3. **Dashboard** placeholder cards (today's bookings, pending orders, revenue today) — wired up in later sub-phases.
4. **Users**: searchable, paged table; user detail page (profile, birth profiles, addresses); block/unblock with confirmation.
5. **Astrologer profile**: edit name, bio (English + Hindi), photo upload (to Blob Storage via API), languages.
   - API: `GET/PUT /admin/astrologer`, `POST /admin/uploads` (returns a URL; images only, max 5 MB, resized server-side).
6. **Settings** (Owner only): support phone/email, app links, maintenance message, minimum app version (for forced update).
   - API: `GET/PUT /admin/settings`; public `GET /app-config` for the mobile app.
7. **Admin users** (Owner only): list, add, deactivate, reset password.
8. Every create/update/delete writes to `AuditLog`; an Audit page (Owner only) lists entries with filters.

## Acceptance criteria
- [ ] Owner sees all menus; astrologer does not see Admin users, Settings or Audit.
- [ ] Photo upload works and shows the image from Blob Storage (Azurite locally).
- [ ] Mobile app reads `/app-config` (support contact shown in Profile → Help).
- [ ] Audit entries appear for every admin change.

## Prompt
```
Read CLAUDE.md and docs/build/04-admin-foundation.md.
Implement sub-phase 1.4 on branch feature/1.4-admin-foundation (backend endpoints first, then the admin UI,
then the small mobile change for /app-config). Use Azurite for local Blob Storage.
Finish with the report from CLAUDE.md §7 and update PROGRESS.md.
```
