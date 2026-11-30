# 1.8 — Notifications: push, reminders, deep links

## Goal
Users get timely push notifications that open the right screen; admins can send announcements.

## Scope
1. **Device tokens**: `DeviceToken` (UserId, Token, Platform, AppVersion, Language, LastSeenAt). `POST /me/devices`, `DELETE /me/devices/{token}`; remove tokens Firebase reports as invalid.
2. **Sender**: `INotificationService` using Firebase Admin SDK (FCM HTTP v1). Templates in English and Hindi, chosen by user language. Every send stored in `Notification` (UserId, Type, TitleEn/Hi, BodyEn/Hi, DataJson, SentAt, ReadAt) — also shown in an in-app inbox.
3. **Events**
   - Consultation: confirmed, Meet link added, reminder 24 h and 15 min before, cancelled/rescheduled, refund processed.
   - Payment: failed (with retry link).
   - (Shop and pooja events are added in 1.9 / 1.10 using the same service.)
   - Admin alerts: new booking → email to astrologer and owner (simple SMTP or Azure Communication Services email; ask which).
4. **Scheduler**: hosted background service (or Hangfire with SQL storage — propose and ask) for reminders; safe across restarts; no duplicate sends.
5. **Deep links**: scheme `jyotishkalash://` + Expo Router paths, e.g. `/consultations/{id}`, `/orders/{id}`, `/horoscope`. Tapping a notification from killed, background or foreground state opens the right screen.
6. **Mobile**: permission prompt at a sensible moment (after first booking or from settings, not on first launch); notification inbox with unread badge; per-type toggles in settings (marketing off by default).
7. **Admin**: "Send announcement" (Owner only) to all users or by language, with preview and confirmation; history list.

## Acceptance criteria
- [ ] Booking a consultation sends a confirmation push in the user's language.
- [ ] Reminders arrive at 24 h and 15 min before; restarting the API does not duplicate them.
- [ ] Tapping a notification opens the matching screen from all app states.
- [ ] Announcements reach test devices; opted-out users do not get marketing messages.

## Prompt
```
Read CLAUDE.md and docs/build/08-notifications.md.
Ask me about the scheduler (hosted service vs Hangfire) and the admin email provider before coding.
Implement sub-phase 1.8 on branch feature/1.8-notifications.
Finish with the report from CLAUDE.md §7 and update PROGRESS.md.
```
