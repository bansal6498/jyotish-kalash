import type { FirebaseOptions } from 'firebase/app';

// Web only. The Firebase JS SDK needs the web app's config, which comes from EXPO_PUBLIC_FIREBASE_*
// variables (see WEB.md). Metro inlines EXPO_PUBLIC_* values at build time, so each variable must be
// read with its full literal name; a dynamic `process.env[name]` lookup would stay empty.
// These values are public by design (they ship in every Firebase web app); access is limited by
// the authorised domains in the Firebase console, not by keeping them secret.
export function firebaseWebConfig(
  values: Record<string, string | undefined> = {
    apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
    authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
    projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
    appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
    messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  },
): FirebaseOptions | null {
  const { apiKey, authDomain, projectId, appId, messagingSenderId } = values;
  // Phone auth needs these four; without any of them login shows "not available".
  if (!apiKey || !authDomain || !projectId || !appId) return null;
  return {
    apiKey,
    authDomain,
    projectId,
    appId,
    ...(messagingSenderId ? { messagingSenderId } : {}),
  };
}
