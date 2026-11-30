import Constants from 'expo-constants';

interface AppExtra {
  apiUrl: string;
  appEnv: string;
}

function readExtra(): AppExtra {
  const extra: unknown = Constants.expoConfig?.extra;
  if (typeof extra !== 'object' || extra === null) {
    throw new Error('Missing app config extra; check app.config.ts');
  }
  const { apiUrl, appEnv } = extra as Record<string, unknown>;
  if (typeof apiUrl !== 'string' || typeof appEnv !== 'string') {
    throw new Error('app config extra must contain apiUrl and appEnv strings');
  }
  return { apiUrl: apiUrl.replace(/\/$/, ''), appEnv };
}

export const env = readExtra();
