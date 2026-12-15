# Jyotish Kalash on the web (PWA)

The Expo app also builds for the browser, so iPhone users can open it in Safari and use
**Share → Add to Home Screen** to get a full-screen app. Native Android/iOS builds are unchanged:
the web uses platform files (`*.web.ts(x)`) and `Platform.OS === 'web'` branches only.

## Run locally

```bash
npm run web            # Metro dev server, API from .env.local (local API on :5080 by default)
npm run web:staging    # same, against the staging API (needs the staging CORS change below)
```

Open the printed URL and use the browser's device toolbar (e.g. 375 × 812) to see the phone layout.

## Build

```bash
npm run export:web     # static single-page app in dist/, pointed at the staging API
```

`export:web` sets `APP_PLATFORM=web APP_ENV=staging API_URL=<staging>`; the API URL must match
`build.preview.env.API_URL` in `eas.json` (a test checks this). `APP_PLATFORM=web` tells
`app.config.ts` not to require the native Firebase files (`google-services.json` /
`GoogleService-Info.plist`), which the web does not use.

## Deploy (staging)

Hosting: **Azure Static Web Apps** (Free tier), the same service as the admin panel. The resource
`swa-jk-web-staging` is defined in `infra/staging/main.bicep`; `public/staticwebapp.config.json`
gives the SPA fallback to `index.html` and cache headers.

```bash
../infra/scripts/deploy-staging.sh infra   # once: creates the web Static Web App
npm run deploy:web:staging                 # export + deploy (az login required)
```

The deploy reads the `EXPO_PUBLIC_FIREBASE_*` values from your shell or `.env.local`.

The `firebase` package is pinned to the exact version `@react-native-firebase/app` depends on.
A different version installs a second Firebase core and web login fails with "Component auth
has not been registered yet"; `webConfig.test.ts` checks this. Upgrade both together.

## Required environment variables

| Variable                                   | Where                | Notes                                 |
| ------------------------------------------ | -------------------- | ------------------------------------- |
| `EXPO_PUBLIC_FIREBASE_API_KEY`             | `.env.local` / shell | Firebase web app config               |
| `EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN`         | 〃                   | e.g. `jyotish-kalash.firebaseapp.com` |
| `EXPO_PUBLIC_FIREBASE_PROJECT_ID`          | 〃                   | `jyotish-kalash`                      |
| `EXPO_PUBLIC_FIREBASE_APP_ID`              | 〃                   | the **web** app id (`1:…:web:…`)      |
| `EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | 〃                   | optional                              |

Without the first four, the web app runs but phone login shows "not available in this build".

### Firebase console setup

1. Project settings → Your apps → **Add app → Web**; copy the config into the variables above.
2. Authentication → Settings → **Authorized domains**: add `localhost` (dev) and the Static Web
   App host (`<name>.azurestaticapps.net`, shown by `deploy-staging.sh web`), plus any custom
   domain later.
3. Phone sign-in is already enabled for the native apps; the web uses the same provider with an
   invisible reCAPTCHA. Test phone numbers (Authentication → Sign-in method → Phone) also work on
   the web.

### Backend CORS

Staging allows the web app's origin through `Cors__AdminOrigins__1` in
`infra/staging/main.bicep` (set to the web Static Web App's host). It takes effect when
`deploy-staging.sh infra` is run.

For local web development against a local API, add the web dev server's origin (e.g.
`http://localhost:8081`) to `Cors.AdminOrigins` in
`backend/src/JyotishKalash.Api/appsettings.Development.json`.

## Differences from the native app

| Area                           | Native                                                         | Web                                                                                                             |
| ------------------------------ | -------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Login                          | RN Firebase; Android may read the SMS itself                   | Firebase JS SDK + invisible reCAPTCHA; the user always types the code                                           |
| Token storage                  | Keychain / Keystore (`expo-secure-store`)                      | `localStorage` (see `src/lib/secureStorage.web.ts` for the trade-off)                                           |
| Kundli PDF                     | Real PDF file: share sheet (iOS) / save to Downloads (Android) | Browser print dialog ("Save as PDF", or Share → Save to Files on iOS); if printing fails the HTML is downloaded |
| Date/time pickers              | Native dialog / wheel                                          | Browser `<input type="date                                                                                      | time">` in the same sheet |
| Confirmations (logout, delete) | Native alert                                                   | Browser `confirm()` dialog with the browser's OK/Cancel labels                                                  |
| Network status                 | NetInfo                                                        | `navigator.onLine` + online/offline events                                                                      |
| Push notifications             | Planned (FCM)                                                  | Not supported on the web for now                                                                                |
| Reload                         | n/a                                                            | A page reload starts again from Home                                                                            |
| Desktop                        | n/a                                                            | The phone layout is shown in a centred 480 px column                                                            |

The invisible reCAPTCHA shows Google's small reCAPTCHA badge in the corner while the phone screen
is open; Google's terms require it to stay visible.
