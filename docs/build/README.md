# Build plan — sub-phases

Phase 1 is built in 12 sub-phases. Give Claude **one file at a time**, in order. Each file is self-contained: goal, scope, acceptance criteria and a ready-to-paste prompt.

| # | File | Sub-phase | Depends on | Rough size |
|---|---|---|---|---|
| 1.1 | `01-repo-and-tooling.md` | Repo scaffold, tooling, CI | — | 1 day |
| 1.2 | `02-backend-foundation.md` | API skeleton, database, auth, users | 1.1 | 2–3 days |
| 1.3 | `03-mobile-foundation.md` | App shell, i18n, login, profiles | 1.2 | 2–3 days |
| 1.4 | `04-admin-foundation.md` | Admin shell, login, users, settings | 1.2 | 1–2 days |
| 1.5 | `05-astrology.md` | Kundli, matching, Panchang, horoscope | 1.3, 1.4 | 4–5 days |
| 1.6 | `06-consultations.md` | Availability, slots, bookings | 1.5 | 3 days |
| 1.7 | `07-payments.md` | Razorpay, payments, refunds | 1.6 | 3 days |
| 1.8 | `08-notifications.md` | Push, reminders, deep links | 1.7 | 1–2 days |
| 1.9 | `09-shop.md` | Catalogue, cart, orders | 1.7 | 4 days |
| 1.10 | `10-pooja.md` | Pooja booking, part payments, certificates | 1.7 | 3 days |
| 1.11 | `11-hardening.md` | Security, tests, monitoring, performance, account deletion | all above | 3–4 days |
| 1.12 | `12-infra-and-release.md` | Azure production, EAS, Play Store release kit | 1.11 | 3 days |

## How to use

1. Put `CLAUDE.md` in the repository root and this folder at `docs/build/`.
2. Start a session and paste the **Prompt** section at the bottom of the next sub-phase file.
3. Review what Claude built (test build on your phone / staging admin), then merge the branch.
4. Mark the sub-phase done in `PROGRESS.md` and in the project tracker, then move to the next one.

If a sub-phase is still too big for one session, ask Claude to do it in two parts: **backend first**, then **admin + mobile**.

## Inputs needed before certain sub-phases

| Before | You provide |
|---|---|
| 1.2 | Firebase project created; GitHub repo connected |
| 1.3 | Brand colours, logo, app icon, fonts |
| 1.5 | VedAstro paid API key; astrologer's choice of node type (true/mean Rahu) |
| 1.6 | Session types, durations, prices, working hours, cancellation rules |
| 1.7 | Razorpay account (test keys are enough to start) |
| 1.9 | Product catalogue (names, prices, images, stock), shipping rules |
| 1.10 | Pooja list, prices, part-payment rules, certificate format |
| 1.12 | Azure subscription, Play Console organization account, domain, privacy policy text |
