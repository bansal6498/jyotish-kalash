import { deletePushToken, getPushToken } from '@/features/notifications/push';
import { Platform } from 'react-native';
import type { Language } from '@/i18n';
import { apiRequest } from '@/lib/api';
import { appVersion } from '@/lib/env';

// Kept free of imports from the session store (it imports this file at logout).

/** Tells the API this phone's FCM token, with the app language (pushes come in that language). */
export function registerDevice(token: string, language: Language) {
  return apiRequest('/me/devices', null, {
    method: 'POST',
    body: {
      token,
      platform: Platform.OS === 'ios' ? 'ios' : 'android',
      appVersion,
      language,
    },
  });
}

/** Removes this phone's token (logout). */
export function unregisterDevice(token: string) {
  return apiRequest(`/me/devices/${encodeURIComponent(token)}`, null, { method: 'DELETE' });
}

// The token this app instance last gave the API; logout removes exactly that one.
let registeredToken: string | null = null;

/** Gives the API this phone's token and the app language. Safe to call again (the API upserts). */
export async function registerThisDevice(language: Language): Promise<void> {
  const token = await getPushToken();
  if (!token) return;
  await registerDevice(token, language);
  registeredToken = token;
}

/** A refreshed token replaces the old one on the API. */
export async function registerRefreshedToken(token: string, language: Language): Promise<void> {
  await registerDevice(token, language);
  registeredToken = token;
}

/**
 * Logout: the API stops sending to this phone (best effort: needs the session and a connection).
 * Call before the session tokens are cleared.
 */
export async function unregisterThisDevice(): Promise<void> {
  const token = registeredToken ?? (await getPushToken());
  registeredToken = null;
  if (token) await unregisterDevice(token).catch(() => undefined);
}

/** Logout or ended session: Firebase stops sending to this phone even when the API call failed. */
export async function forgetPushToken(): Promise<void> {
  registeredToken = null;
  await deletePushToken();
}
