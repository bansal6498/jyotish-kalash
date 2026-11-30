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
const apiUrl =
  process.env.API_URL || (appEnv === 'development' ? 'http://10.0.2.2:5080' : undefined);
if (!apiUrl) {
  throw new Error(`API_URL is required when APP_ENV is "${appEnv}"`);
}

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'Jyotish Kalash',
  slug: 'jyotish-kalash',
  version: '0.1.0',
  scheme: 'jyotishkalash',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'light',
  android: {
    package: 'com.jyotishkalash.app',
    adaptiveIcon: {
      backgroundColor: '#E6F4FE',
      foregroundImage: './assets/android-icon-foreground.png',
      backgroundImage: './assets/android-icon-background.png',
      monochromeImage: './assets/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: false,
  },
  web: {
    favicon: './assets/favicon.png',
  },
  plugins: ['expo-router'],
  experiments: {
    typedRoutes: true,
  },
  extra: {
    apiUrl,
    appEnv,
  },
});
