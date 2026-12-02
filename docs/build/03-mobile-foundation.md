# 1.3 — Mobile foundation: app shell, i18n, login, profiles

## Goal
A branded Android app where a user picks a language, logs in with phone OTP, completes a profile with birth details, and sees the home screen layout that later features plug into.

## Scope
1. **Design system**
   - Theme from brand assets (colours, fonts, logo) in `mobile/src/theme`. Light theme; dark theme optional.
   - Base components: Button, TextInput, Card, ListItem, Screen wrapper, Header, Empty/Error/Loading states, Toast.
   - App icon, adaptive icon and splash screen configured in `app.config.ts`.
2. **i18n**
   - i18next with `en.json` and `hi.json`; language picker on first launch; changeable in settings; saved to profile.
   - Devanagari font that renders well on low-end Android.
3. **Navigation (Expo Router)**
   - `(auth)`: language → phone number → OTP → profile setup (name + primary birth profile).
   - `(tabs)`: Home, Kundli, Consult, Shop, Profile (tabs show placeholders until their sub-phase).
   - Stack screens for settings, birth profiles, addresses.
4. **Auth**
   - Firebase phone auth (`@react-native-firebase/auth`) with auto-retrieval on Android where available; resend timer; error messages in both languages.
   - Exchange Firebase ID token at `POST /auth/firebase`; store tokens in `expo-secure-store`.
   - API client (fetch or axios) with automatic refresh on 401 and logout on refresh failure.
5. **Profile**
   - Edit name, email, gender, language.
   - Birth profiles: list, add, edit, delete, set primary. Fields: name, gender, date, time (with "time unknown"), place via `/places/search` with debounce.
   - Addresses: list, add, edit, delete, set default; Indian states list; 6-digit pincode validation.
6. **Home screen layout** (placeholders): greeting, today's Panchang card, my sign's horoscope card, "Book consultation" banner, Kundli shortcut, shop/pooja tiles.
7. **Quality**
   - Works offline gracefully (cached data, clear "no connection" state).
   - Accessible touch targets, font scaling respected.

## Out of scope
Real Kundli/horoscope/booking/shop data (later sub-phases), push notifications.

## Acceptance criteria
- [x] Fresh install → language → OTP login → profile setup → home, in Hindi and in English.
- [x] Kill and reopen the app: user stays logged in; expired access token refreshes silently.
- [x] Birth profiles and addresses persist via the API.
- [x] Every visible string comes from `en.json`/`hi.json`.
- [x] Runs on a development build (EAS `development` profile) on a real Android phone.

## Prompt
```
Read CLAUDE.md and docs/build/03-mobile-foundation.md.
Implement sub-phase 1.3 on branch feature/1.3-mobile-foundation.
Brand assets are in <path or "ask me">. Read current Expo and React Native Firebase docs for phone auth
(it needs a development build, not Expo Go). Finish with the report from CLAUDE.md §7 and update PROGRESS.md.
```
