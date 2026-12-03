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

// google-services.json (Firebase Android config) is never committed. Locally it sits at
// mobile/google-services.json (git-ignored); on EAS Build, GOOGLE_SERVICES_JSON is a "file"
// environment variable whose value is the path on the build runner.
// EAS CLI also evaluates this file on the developer's machine before uploading, where that path
// doesn't exist yet; trust the variable there and check the file only on the build runner.
const googleServicesFile = process.env.GOOGLE_SERVICES_JSON || './google-services.json';
const firebaseConfigured =
  existsSync(googleServicesFile) ||
  (Boolean(process.env.GOOGLE_SERVICES_JSON) && process.env.EAS_BUILD !== 'true');
if (!firebaseConfigured && appEnv !== 'development') {
  throw new Error(`google-services.json not found at "${googleServicesFile}"`);
}

// Brand colours used before JS loads (splash, adaptive icon). Keep in sync with src/theme/colors.ts.
// Icon and splash images come from the primary logo: scripts/generate-brand-assets.py.
const BRAND_SAFFRON = '#A64B0A';
const BRAND_CREAM = '#FFF8EF';

// EAS project (expo.dev/accounts/bansalpb/projects/jyotish-kalash). Not a secret.
const EAS_OWNER = 'bansalpb';
const EAS_PROJECT_ID = '2229ec0f-509e-4c30-8384-2b576226a7dd';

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
  android: {
    package: 'com.jyotishkalash.app',
    adaptiveIcon: {
      backgroundColor: BRAND_SAFFRON,
      foregroundImage: './assets/android-icon-foreground.png',
      backgroundImage: './assets/android-icon-background.png',
      monochromeImage: './assets/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: false,
    ...(firebaseConfigured ? { googleServicesFile } : {}),
  },
  web: {
    favicon: './assets/favicon.png',
  },
  plugins: [
    'expo-router',
    'expo-secure-store',
    'expo-localization',
    '@react-native-community/datetimepicker',
    [
      'expo-splash-screen',
      { image: './assets/splash-icon.png', imageWidth: 160, backgroundColor: BRAND_CREAM },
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
        ],
      },
    ],
    // Native Firebase needs google-services.json at prebuild time. Without it (fresh clone, Expo Go)
    // the app still builds and phone login shows a "not available in this build" message.
    ...(firebaseConfigured
      ? [
          // Must come before the RNFB plugins; see plugins/withFirebaseBom.js.
          ['./plugins/withFirebaseBom.js', { bom: FIREBASE_ANDROID_BOM }] as [string, unknown],
          '@react-native-firebase/app',
          '@react-native-firebase/auth',
        ]
      : []),
  ],
  experiments: {
    typedRoutes: true,
  },
  extra: {
    apiUrl,
    appEnv,
    firebaseConfigured,
    eas: { projectId: EAS_PROJECT_ID },
  },
});
