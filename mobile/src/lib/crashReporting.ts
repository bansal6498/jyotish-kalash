import { env } from '@/lib/env';

// Firebase Crashlytics (React Native Firebase, modular API). Native only; the web build uses
// crashReporting.web.ts. The module is loaded lazily, like phone auth, so a build without Firebase or
// without the Crashlytics native code (Expo Go, an older dev client) runs without crash reports.
// Creating the instance installs the global JS error handler (firebase.json sets how it behaves).
// Each report carries the app version and build number, so crashes are tracked per release.
type CrashlyticsModule = typeof import('@react-native-firebase/crashlytics');

let loaded: Promise<CrashlyticsModule | null> | null = null;

function crashlytics(): Promise<CrashlyticsModule | null> {
  loaded ??= env.firebaseConfigured
    ? import('@react-native-firebase/crashlytics').catch(() => null)
    : Promise.resolve(null);
  return loaded;
}

/** Starts crash reporting and tags reports with the environment (staging / production). */
export async function startCrashReporting(): Promise<void> {
  try {
    const module = await crashlytics();
    if (!module) return;
    const instance = module.getCrashlytics();
    await module.setAttribute(instance, 'appEnv', env.appEnv);
  } catch {
    // Crash reporting must never break the app.
  }
}

/**
 * Links reports to our internal user id (a GUID), or clears it after logout. Never the phone
 * number or name: reports leave our systems.
 */
export async function setCrashReportingUser(userId: string | null): Promise<void> {
  try {
    const module = await crashlytics();
    if (!module) return;
    await module.setUserId(module.getCrashlytics(), userId ?? '');
  } catch {
    // ignore
  }
}

/** Records a handled error that should still be looked at (non-fatal). */
export async function reportError(error: unknown, context: string): Promise<void> {
  try {
    const module = await crashlytics();
    if (!module) return;
    const instance = module.getCrashlytics();
    module.log(instance, context);
    await module.recordError(instance, error instanceof Error ? error : new Error(String(error)));
  } catch {
    // ignore
  }
}
