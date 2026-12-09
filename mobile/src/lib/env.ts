import Constants from 'expo-constants';
import { Platform } from 'react-native';

interface AppExtra {
  apiUrl: string;
  appEnv: string;
  firebaseConfigured: boolean;
}

const DEV_API_PORT = 5080;

/**
 * Development without API_URL: use the host that serves the JS bundle (Metro), which is the
 * developer's computer as the phone or emulator sees it, e.g. "192.168.1.35:8081".
 */
function devApiUrl(appEnv: string): string {
  // On the web the page itself is served by Metro, so its host is the developer's computer.
  const host =
    Platform.OS === 'web' && typeof window !== 'undefined'
      ? window.location.hostname
      : Constants.expoConfig?.hostUri?.split(':')[0];
  if (appEnv !== 'development' || !host) {
    throw new Error('API_URL is not set (see mobile/.env.example)');
  }
  return `http://${host}:${String(DEV_API_PORT)}`;
}

function readExtra(): AppExtra {
  const extra: unknown = Constants.expoConfig?.extra;
  if (typeof extra !== 'object' || extra === null) {
    throw new Error('Missing app config extra; check app.config.ts');
  }
  const { apiUrl, appEnv, firebaseConfigured } = extra as Record<string, unknown>;
  if (typeof appEnv !== 'string') {
    throw new Error('app config extra must contain an appEnv string');
  }
  // app.config.ts records whether each platform's build was prebuilt with its Firebase file.
  const firebase =
    typeof firebaseConfigured === 'object' && firebaseConfigured !== null
      ? (firebaseConfigured as Record<string, unknown>)[Platform.OS]
      : undefined;
  const url = typeof apiUrl === 'string' && apiUrl !== '' ? apiUrl : devApiUrl(appEnv);
  return {
    apiUrl: url.replace(/\/$/, ''),
    appEnv,
    firebaseConfigured: firebase === true,
  };
}

export const env = readExtra();
export const appVersion = Constants.expoConfig?.version ?? '0.0.0';
