import { PermissionsAndroid, Platform } from 'react-native';
import type { PushEvents, PushPayload } from '@/features/notifications/pushTypes';
import { env } from '@/lib/env';

// React Native Firebase Cloud Messaging (modular API). Native code: works only in a development or
// release build prebuilt with the Firebase config file, never in Expo Go or on the web. The module
// is imported lazily, like Firebase Auth (see features/auth/phoneAuth.ts), so builds without
// Firebase still run; every function then reports "no push" instead of throwing.

type MessagingModule = typeof import('@react-native-firebase/messaging');

export const pushSupported = env.firebaseConfigured;

async function messaging(): Promise<MessagingModule | null> {
  if (!env.firebaseConfigured) return null;
  try {
    return await import('@react-native-firebase/messaging');
  } catch {
    return null;
  }
}

const ANDROID_NOTIFICATION_PERMISSION = 'android.permission.POST_NOTIFICATIONS' as const;
// Android 13 (API 33) added the runtime permission; older versions allow notifications.
const needsAndroidPermission = Platform.OS === 'android' && Number(Platform.Version) >= 33;

/** Whether the system lets this app show notifications. */
export async function hasPushPermission(): Promise<boolean> {
  const m = await messaging();
  if (!m) return false;
  if (Platform.OS === 'android') {
    return needsAndroidPermission
      ? PermissionsAndroid.check(ANDROID_NOTIFICATION_PERMISSION)
      : true;
  }
  const status = await m.hasPermission(m.getMessaging());
  return (
    status === m.AuthorizationStatus.AUTHORIZED || status === m.AuthorizationStatus.PROVISIONAL
  );
}

/** Shows the system permission prompt (if the system still allows it). Returns whether granted. */
export async function requestPushPermission(): Promise<boolean> {
  const m = await messaging();
  if (!m) return false;
  if (Platform.OS === 'android') {
    if (!needsAndroidPermission) return true;
    const result = await PermissionsAndroid.request(ANDROID_NOTIFICATION_PERMISSION);
    return result === PermissionsAndroid.RESULTS.GRANTED;
  }
  // React Native Firebase marks its permission calls deprecated in favour of expo-notifications /
  // react-native-permissions, but they still work in v27 and avoid a second push module (Expo's
  // would register a second Android messaging service). Revisit with the iOS release.
  const status = await m.requestPermission(m.getMessaging());
  return (
    status === m.AuthorizationStatus.AUTHORIZED || status === m.AuthorizationStatus.PROVISIONAL
  );
}

/** The FCM registration token of this device, or null when push is not available. */
export async function getPushToken(): Promise<string | null> {
  const m = await messaging();
  if (!m) return null;
  try {
    return await m.getToken(m.getMessaging());
  } catch {
    return null;
  }
}

/** Stops FCM sending to this device (logout); a new token is issued on the next getToken. */
export async function deletePushToken(): Promise<void> {
  const m = await messaging();
  if (!m) return;
  try {
    await m.deleteToken(m.getMessaging());
  } catch {
    // Best effort.
  }
}

function toPayload(message: {
  data?: Record<string, string | object> | undefined;
  notification?: { title?: string | undefined; body?: string | undefined } | undefined;
}): PushPayload {
  const text = (value: string | object | undefined) => (typeof value === 'string' ? value : null);
  return {
    path: text(message.data?.path),
    notificationId: text(message.data?.notificationId),
    type: text(message.data?.type),
    title: message.notification?.title ?? null,
    body: message.notification?.body ?? null,
  };
}

/** Subscribes once the module has loaded; the returned function unsubscribes. */
function subscribe(attach: (m: MessagingModule) => () => void): () => void {
  let stop: (() => void) | null = null;
  let cancelled = false;
  void messaging().then((m) => {
    if (m && !cancelled) stop = attach(m);
  });
  return () => {
    cancelled = true;
    stop?.();
  };
}

export const onPushTokenRefresh: PushEvents['onTokenRefresh'] = (listener) =>
  subscribe((m) => m.onTokenRefresh(m.getMessaging(), listener));

export const onPushMessage: PushEvents['onMessage'] = (listener) =>
  subscribe((m) => m.onMessage(m.getMessaging(), (message) => listener(toPayload(message))));

export const onPushOpened: PushEvents['onOpened'] = (listener) =>
  subscribe((m) =>
    m.onNotificationOpenedApp(m.getMessaging(), (message) => listener(toPayload(message))),
  );

/** The notification that started the app from a killed state, if any (returned once). */
export async function getInitialPush(): Promise<PushPayload | null> {
  const m = await messaging();
  if (!m) return null;
  try {
    const message = await m.getInitialNotification(m.getMessaging());
    return message ? toPayload(message) : null;
  } catch {
    return null;
  }
}
