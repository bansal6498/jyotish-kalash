/// <reference types="node" />
import { existsSync } from 'node:fs';
import type { ConfigContext, ExpoConfig } from 'expo/config';

// API_URL and APP_ENV come from .env (loaded by Expo CLI) locally,
// and from eas.json profile env / EAS environment variables on EAS Build.
type AppEnv = 'development' | 'staging' | 'production';

const APP_ENVS: readonly AppEnv[] = ['development', 'staging', 'production'];

function readAppEnv(): AppEnv {
  const value = process.env.APP_ENV || 'development';
  if (!APP_ENVS.includes(value as AppEnv)) {
    throw new Error(`APP_ENV must be one of ${APP_ENVS.join(', ')}; got "${value}"`);
  }
  return value as AppEnv;
}

const appEnv = readAppEnv();

// Android emulator reaches the host machine's localhost at 10.0.2.2.
// In development API_URL may be left empty: the app then calls port 5080 on the computer that
// serves the JS bundle (see src/lib/env.ts), so a changing Wi-Fi IP needs no config change.
const apiUrl = process.env.API_URL || null;
if (!apiUrl && appEnv !== 'development') {
  throw new Error(`API_URL is required when APP_ENV is "${appEnv}"`);
}

// Firebase config files are never committed. Locally they sit in mobile/ (git-ignored):
// google-services.json (Android) and GoogleService-Info.plist (iOS). On EAS Build,
// GOOGLE_SERVICES_JSON and GOOGLE_SERVICE_INFO_PLIST are "file" environment variables whose
// value is the path on the build runner.
// EAS CLI also evaluates this file on the developer's machine before uploading, where that path
// doesn't exist yet; trust the variable there and check the file only on the build runner.
function firebaseFile(envVar: string, localPath: string) {
  const path = process.env[envVar] || localPath;
  const configured =
    existsSync(path) || (Boolean(process.env[envVar]) && process.env.EAS_BUILD !== 'true');
  return { path, configured };
}

const androidFirebase = firebaseFile('GOOGLE_SERVICES_JSON', './google-services.json');
const iosFirebase = firebaseFile('GOOGLE_SERVICE_INFO_PLIST', './GoogleService-Info.plist');

// Web builds (`npm run web`, `npm run export:web`) set APP_PLATFORM=web. They use the Firebase JS SDK,
// configured from EXPO_PUBLIC_FIREBASE_* (see WEB.md), so the native config files are not needed.
const webBuild = process.env.APP_PLATFORM === 'web';

// iOS push needs the Push Notifications capability (aps-environment entitlement), which a free
// personal Apple team cannot sign. So it is added only for builds that opt in (IOS_PUSH=true, set
// in the preview and production profiles of eas.json, which use the paid team). Local device builds
// still run; they just get no push. The APNs key must also be uploaded in the Firebase console.
const iosPush = process.env.IOS_PUSH === 'true';

// A release build must have Firebase (phone login) on the platform being built. EAS tells us the
// platform; elsewhere (e.g. `expo config`) we can't know it, so either file is enough.
const buildPlatform = process.env.EAS_BUILD_PLATFORM;
if (appEnv !== 'development' && !webBuild) {
  if (buildPlatform === 'android' && !androidFirebase.configured) {
    throw new Error(`google-services.json not found at "${androidFirebase.path}"`);
  }
  if (buildPlatform === 'ios' && !iosFirebase.configured) {
    throw new Error(`GoogleService-Info.plist not found at "${iosFirebase.path}"`);
  }
  if (!buildPlatform && !androidFirebase.configured && !iosFirebase.configured) {
    throw new Error('No Firebase config found (google-services.json / GoogleService-Info.plist)');
  }
}

// Brand colour used before JS loads (splash, adaptive icon). Keep in sync with src/theme/colors.ts.
// Launcher icons: scripts/generate-launcher-icons.py (gold emblem on night blue).
// Splash and in-app logos: scripts/generate-brand-assets.py.
const BRAND_NIGHT = '#10152B';

// EAS project (expo.dev/accounts/bansalpb/projects/jyotish-kalash). Not a secret.
const EAS_OWNER = 'bansalpb';
const EAS_PROJECT_ID = '2229ec0f-509e-4c30-8384-2b576226a7dd';

// iOS app ID. Same as the Android package so both stores list the same app identity.
const IOS_BUNDLE_ID = 'com.jyotishkalash.app';

// Kotlin 2.2-compatible Firebase Android BoM (Expo SDK 58). Remove the pin with Kotlin >= 2.4.
const FIREBASE_ANDROID_BOM = '34.19.0';

const font = (pkg: string, file: string) => `./node_modules/@expo-google-fonts/${pkg}/${file}`;

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'Jyotish Kalash',
  slug: 'jyotish-kalash',
  version: '0.1.0',
  scheme: 'jyotishkalash',
  owner: EAS_OWNER,
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'light',
  ios: {
    bundleIdentifier: IOS_BUNDLE_ID,
    // Phone-first layout; iPad runs it in iPhone compatibility mode.
    supportsTablet: false,
    infoPlist: {
      // Only standard HTTPS/TLS is used, so no export-compliance documents are needed.
      ITSAppUsesNonExemptEncryption: false,
      // Lets Razorpay Checkout open these UPI apps directly (react-native-razorpay README).
      LSApplicationQueriesSchemes: ['tez', 'phonepe', 'paytmmp'],
      // Lets a push wake the app in the background (React Native Firebase Messaging).
      UIBackgroundModes: ['remote-notification'],
    },
    ...(iosPush ? { entitlements: { 'aps-environment': 'production' } } : {}),
    ...(iosFirebase.configured ? { googleServicesFile: iosFirebase.path } : {}),
  },
  android: {
    package: 'com.jyotishkalash.app',
    adaptiveIcon: {
      backgroundColor: BRAND_NIGHT,
      foregroundImage: './assets/android-icon-foreground.png',
      backgroundImage: './assets/android-icon-background.png',
      monochromeImage: './assets/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: false,
    // Android 13+ asks before showing notifications (requested after the first booking or in Settings).
    permissions: ['android.permission.POST_NOTIFICATIONS'],
    ...(androidFirebase.configured ? { googleServicesFile: androidFirebase.path } : {}),
  },
  // Web / PWA (see WEB.md). A single-page app: public/index.html is the page shell (iOS home-screen
  // meta tags, safe areas, desktop column) and public/manifest.json the PWA manifest.
  web: {
    bundler: 'metro',
    output: 'single',
    favicon: './assets/favicon.png',
    name: 'Jyotish Kalash',
    shortName: 'Jyotish',
    description: 'Kundli, matching, Panchang and consultations',
    lang: 'en',
    themeColor: BRAND_NIGHT,
    backgroundColor: BRAND_NIGHT,
    display: 'standalone',
    orientation: 'portrait',
    startUrl: '/',
  },
  plugins: [
    'expo-router',
    'expo-secure-store',
    'expo-localization',
    '@react-native-community/datetimepicker',
    [
      'expo-image-picker',
      {
        photosPermission: 'Jyotish Kalash uses your photos so you can set a profile picture.',
        cameraPermission: 'Jyotish Kalash uses the camera so you can take a profile picture.',
      },
    ],
    [
      'expo-splash-screen',
      // Same emblem, size and colour as the first frame of src/components/AppSplash.tsx.
      { image: './assets/splash-icon.png', imageWidth: 160, backgroundColor: BRAND_NIGHT },
    ],
    [
      'expo-font',
      {
        // On Android the file name becomes the font family (see src/theme/typography.ts).
        fonts: [
          font('noto-sans', '400Regular/NotoSans_400Regular.ttf'),
          font('noto-sans', '500Medium/NotoSans_500Medium.ttf'),
          font('noto-sans', '700Bold/NotoSans_700Bold.ttf'),
          font('noto-sans-devanagari', '400Regular/NotoSansDevanagari_400Regular.ttf'),
          font('noto-sans-devanagari', '500Medium/NotoSansDevanagari_500Medium.ttf'),
          font('noto-sans-devanagari', '700Bold/NotoSansDevanagari_700Bold.ttf'),
          // Display serif for headings (Latin + Devanagari in one file).
          font('tiro-devanagari-hindi', '400Regular/TiroDevanagariHindi_400Regular.ttf'),
        ],
      },
    ],
    // React Native Firebase 27 ships the Firebase Apple SDK through Swift Package Manager, which
    // needs dynamic frameworks on iOS (https://rnfirebase.io/, Expo section).
    ['expo-build-properties', { ios: { useFrameworks: 'dynamic' } }],
    // Lets React Native's bundling script write ip.txt on device builds; see the plugin.
    './plugins/withNoScriptSandboxing.js',
    // Hides warnings from third-party pods and their headers in Xcode; see the plugin.
    './plugins/withQuietThirdPartyWarnings.js',
    // Native Firebase needs its config file at prebuild time. Without it (fresh clone, Expo Go)
    // the app still builds and phone login shows a "not available in this build" message.
    // Each platform gets Firebase only when its own file is present; see the plugin.
    ...(androidFirebase.configured
      ? [
          // Must come before the RNFB plugins; see plugins/withFirebaseBom.js.
          ['./plugins/withFirebaseBom.js', { bom: FIREBASE_ANDROID_BOM }] as [string, unknown],
        ]
      : []),
    [
      './plugins/withFirebasePlatforms.js',
      { android: androidFirebase.configured, ios: iosFirebase.configured },
    ],
  ],
  experiments: {
    typedRoutes: true,
  },
  extra: {
    apiUrl,
    appEnv,
    // Per platform: src/lib/env.ts picks the one the app runs on.
    firebaseConfigured: { android: androidFirebase.configured, ios: iosFirebase.configured },
    eas: { projectId: EAS_PROJECT_ID },
  },
});
