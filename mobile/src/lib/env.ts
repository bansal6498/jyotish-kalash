import Constants from 'expo-constants';

interface AppExtra {
  apiUrl: string;
  appEnv: string;
  firebaseConfigured: boolean;
}

function readExtra(): AppExtra {
  const extra: unknown = Constants.expoConfig?.extra;
  if (typeof extra !== 'object' || extra === null) {
    throw new Error('Missing app config extra; check app.config.ts');
  }
  const { apiUrl, appEnv, firebaseConfigured } = extra as Record<string, unknown>;
  if (typeof apiUrl !== 'string' || typeof appEnv !== 'string') {
    throw new Error('app config extra must contain apiUrl and appEnv strings');
  }
  return {
    apiUrl: apiUrl.replace(/\/$/, ''),
    appEnv,
    firebaseConfigured: firebaseConfigured === true,
  };
}

export const env = readExtra();
export const appVersion = Constants.expoConfig?.version ?? '0.0.0';
