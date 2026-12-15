# Release test checklist (Phase 1)

Run on **staging** with an **EAS preview build** (Razorpay test keys), before every Play Store release.
Every user flow is checked on **3 Android phones** and in **both languages**. Admin flows are checked once in each
admin language, signed in as the owner and as the astrologer where the role matters.

## Before the manual run: automated checks

All must pass on the release commit (CI runs the same, plus the security scan):

```bash
cd backend && dotnet build && dotnet test
cd admin && npm run lint && npm run typecheck && npm run build
cd mobile && npm run lint && npm run typecheck && npx jest
```

Coverage of the Application layer (business rules), target at least 70 % of lines, unit and integration tests together:

```bash
cd backend
dotnet test --project tests/JyotishKalash.UnitTests --coverage --coverage-output-format cobertura --coverage-output /tmp/cov-unit.xml
dotnet test --project tests/JyotishKalash.IntegrationTests --coverage --coverage-output-format cobertura --coverage-output /tmp/cov-int.xml
python3 scripts/coverage-summary.py JyotishKalash.Application /tmp/cov-unit.xml /tmp/cov-int.xml
```

2026-12-15 (`feature/1.11-hardening`): 91.2 % (8,358 of 9,167 lines); lowest folder Shop 74.3 %. Unit tests alone 67.6 %.

## Devices

Pick phones that cover small screens, old Android and a common Indian brand. Note the exact models used.

| Slot | Profile                                         | Model / Android version / screen | Tester | Date |
| ---- | ----------------------------------------------- | -------------------------------- | ------ | ---- |
| A    | Low-end, small screen (≤ 5.5", 2–3 GB RAM)      |                                  |        |      |
| B    | Mid-range Xiaomi / Samsung / Realme, Android 13 |                                  |        |      |
| C    | Recent phone, Android 15–16, large font set     |                                  |        |      |

On phone C set **Settings → Display → Font size** to the largest step and display size to large: every screen must stay
readable with no clipped or overlapping text (Hindi lines are taller than English).

Mark each cell ✅ pass, ❌ fail (raise an issue and write its number), or — not applicable.

## 1. App start, language and login

| #   | Check                                                                                                         | A en | A hi | B en | B hi | C en | C hi |
| --- | ------------------------------------------------------------------------------------------------------------- | ---- | ---- | ---- | ---- | ---- | ---- |
| 1.1 | Cold start to the first usable screen in under 3 s (stopwatch from tapping the icon, second launch)           |      |      |      |      |      |      |
| 1.2 | First launch: choose language; the whole app switches, including dates and numbers                            |      |      |      |      |      |      |
| 1.3 | Phone OTP login: SMS arrives, auto-read works on Android, wrong code shows an error, resend works after timer |      |      |      |      |      |      |
| 1.4 | "Skip for now" (guest): Home, Panchang, horoscope and shop browse work; actions that need login ask for it    |      |      |      |      |      |      |
| 1.5 | Profile setup: name, city search, birth date and time; saves and lands on Home                                |      |      |      |      |      |      |
| 1.6 | Kill the app and reopen: still signed in; after 30+ days of no use, asked to log in again                     |      |      |      |      |      |      |
| 1.7 | Airplane mode: offline banner shows; cached Home, Kundli and orders still show; no crash                      |      |      |      |      |      |      |
| 1.8 | Notification permission asked after the first booking, not at start                                           |      |      |      |      |      |      |

## 2. Kundli and matching

| #   | Check                                                                                        | A en | A hi | B en | B hi | C en | C hi |
| --- | -------------------------------------------------------------------------------------------- | ---- | ---- | ---- | ---- | ---- | ---- |
| 2.1 | Add birth profiles (self, family); edit; delete; primary marked                              |      |      |      |      |      |      |
| 2.2 | Kundli: D1, D9 and other vargas, planets, nakshatra/pada, Vimshottari dasha, Manglik         |      |      |      |      |      |      |
| 2.3 | Second open of the same Kundli is instant (cached)                                           |      |      |      |      |      |      |
| 2.4 | Kundli PDF: create, share, open                                                              |      |      |      |      |      |      |
| 2.5 | Matching: two profiles → 36-point score, each koota, Nadi/Bhakoot notes, Manglik shown apart |      |      |      |      |      |      |
| 2.6 | Saved matches list; reopen; delete                                                           |      |      |      |      |      |      |

## 3. Daily content

| #   | Check                                                                                         | A en | A hi | B en | B hi | C en | C hi |
| --- | --------------------------------------------------------------------------------------------- | ---- | ---- | ---- | ---- | ---- | ---- |
| 3.1 | Daily horoscope for all 12 signs; today's text matches what the admin published               |      |      |      |      |      |      |
| 3.2 | Panchang for the current city and for a picked city; sunrise/sunset in IST; Choghadiya        |      |      |      |      |      |      |
| 3.3 | Empty states: horoscope not published yet, Panchang with no city, no saved Kundli / no orders |      |      |      |      |      |      |

## 4. Consultations

| #   | Check                                                                                             | A en | A hi | B en | B hi | C en | C hi |
| --- | ------------------------------------------------------------------------------------------------- | ---- | ---- | ---- | ---- | ---- | ---- |
| 4.1 | Book a slot (audio and video), pay with Razorpay test card / UPI; booking shows Confirmed         |      |      |      |      |      |      |
| 4.2 | Close Razorpay without paying: booking shows unpaid, slot freed after the hold expires            |      |      |      |      |      |      |
| 4.3 | Admin pastes Meet link → push arrives; "Join" opens Google Meet                                   |      |      |      |      |      |      |
| 4.4 | Reschedule within the allowed window and limit; cancel with the refund rule shown; refund appears |      |      |      |      |      |      |
| 4.5 | My consultations: upcoming and past                                                               |      |      |      |      |      |      |

## 5. Shop

| #   | Check                                                                                        | A en | A hi | B en | B hi | C en | C hi |
| --- | -------------------------------------------------------------------------------------------- | ---- | ---- | ---- | ---- | ---- | ---- |
| 5.1 | Browse categories, product detail with images (load quickly, no layout jump), search         |      |      |      |      |      |      |
| 5.2 | Cart: add, change quantity, stock limit message, remove                                      |      |      |      |      |      |      |
| 5.3 | Checkout with a saved address and with a new address; pay; order Paid; invoice PDF downloads |      |      |      |      |      |      |
| 5.4 | Order tracking: Packed → Shipped (tracking link) → Delivered, each with a push               |      |      |      |      |      |      |
| 5.5 | Cancel a paid order before packing: refund shown                                             |      |      |      |      |      |      |

## 6. Pooja

| #   | Check                                                                                       | A en | A hi | B en | B hi | C en | C hi |
| --- | ------------------------------------------------------------------------------------------- | ---- | ---- | ---- | ---- | ---- | ---- |
| 6.1 | Book a pooja with participants and sankalp; pay advance; pay the rest later (part payments) |      |      |      |      |      |      |
| 6.2 | Rebook a completed pooja                                                                    |      |      |      |      |      |      |
| 6.3 | Certificate downloads after the admin uploads it                                            |      |      |      |      |      |      |

## 7. Profile, settings and account

| #   | Check                                                                                                                                                                                 | A en | A hi | B en | B hi | C en | C hi |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- | ---- | ---- | ---- | ---- | ---- |
| 7.1 | Edit profile; addresses add/edit/default/delete; payments history                                                                                                                     |      |      |      |      |      |      |
| 7.2 | Notification settings per category; turning push off in Android settings is reflected                                                                                                 |      |      |      |      |      |      |
| 7.3 | Help: call, WhatsApp, email links open; privacy policy and terms open                                                                                                                 |      |      |      |      |      |      |
| 7.4 | Log out: back to login; another number logs in and sees none of the first user's data                                                                                                 |      |      |      |      |      |      |
| 7.5 | **Delete my account** with a paid order in progress: refused, the order is listed and opens                                                                                           |      |      |      |      |      |      |
| 7.6 | **Delete my account** with nothing open: confirm → logged out; logging in with the same number creates a new, empty account; the admin sees the old orders without name/phone/address |      |      |      |      |      |      |
| 7.7 | Public page `/account-deletion.html` opens on the phone browser, both languages, support contacts shown                                                                               |      |      |      |      |      |      |

## 8. Resilience

| #   | Check                                                                                                                                        | A en | A hi | B en | B hi | C en | C hi |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------- | ---- | ---- | ---- | ---- | ---- | ---- |
| 8.1 | Admin sets **minimum app version** above this build → the app shows "Update required" with a working Play Store link                         |      |      |      |      |      |      |
| 8.2 | Admin turns **maintenance** on with en/hi messages → the app shows the message in its language; turning it off opens the app within a minute |      |      |      |      |      |      |
| 8.3 | VedAstro unreachable (staging: point `VedAstro:BaseUrl` at a dead host): cached Kundli shows; new Kundli shows a friendly "try later"        |      |      |      |      |      |      |
| 8.4 | Razorpay order creation failing: checkout shows "payments unavailable", nothing is charged                                                   |      |      |      |      |      |      |
| 8.5 | Crash test: in a preview build, a forced crash appears in Firebase Crashlytics under this version with `appEnv=staging`                      |      |      |      |      |      |      |

## 9. Accessibility and polish (every phone, both languages)

| #   | Check                                                                                                    | A en | A hi | B en | B hi | C en | C hi |
| --- | -------------------------------------------------------------------------------------------------------- | ---- | ---- | ---- | ---- | ---- | ---- |
| 9.1 | TalkBack: every button, icon button and tab is announced with a meaningful label                         |      |      |      |      |      |      |
| 9.2 | Largest font size: no clipped buttons, chips or tab labels; long Hindi words wrap instead of overflowing |      |      |      |      |      |      |
| 9.3 | Text contrast is readable outdoors (muted text on ivory and lavender on navy)                            |      |      |      |      |      |      |
| 9.4 | Long lists (shop, orders, horoscope signs, dasha periods) scroll smoothly on phone A                     |      |      |      |      |      |      |
| 9.5 | Touch targets are at least 48 dp (no mis-taps on phone A)                                                |      |      |      |      |      |      |

## 10. Admin panel (desktop browser, en and hi)

| #     | Check                                                                                                           | Owner en | Owner hi | Astrologer en |
| ----- | --------------------------------------------------------------------------------------------------------------- | -------- | -------- | ------------- |
| 10.1  | Login; 5 wrong passwords lock the account for 15 minutes with a clear message; owner password reset unlocks it  |          |          |               |
| 10.2  | Users: search, detail, birth profiles and Kundli, block/unblock                                                 |          |          |               |
| 10.3  | Users: **Delete account** (owner only; hidden for the astrologer); refused with open items; then succeeds       |          |          |               |
| 10.4  | Horoscopes: write/generate, edit en and hi, publish a day, copy                                                 |          |          |               |
| 10.5  | Astrologer: profile, prices, availability, blocked periods                                                      |          |          |               |
| 10.6  | Consultations: list, paste Meet link, notes, complete, cancel                                                   |          |          |               |
| 10.7  | Shop: categories, products with images, stock, orders status changes, invoice                                   |          |          |               |
| 10.8  | Pooja: poojas, bookings, schedule, upload certificate                                                           |          |          |               |
| 10.9  | Payments: list, detail; refund full and part (owner only); appears in the audit log                             |          |          |               |
| 10.10 | Announcements send a push; settings (support contacts, maintenance, minimum version); admin accounts; audit log |          |          |               |
| 10.11 | Deactivated admin is signed out on the next click                                                               |          |          |               |

## Sign-off

| Release / build | Result | Open issues | Signed off by |
| --------------- | ------ | ----------- | ------------- |
|                 |        |             |               |
