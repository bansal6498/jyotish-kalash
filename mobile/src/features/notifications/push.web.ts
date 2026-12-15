import type { PushEvents } from '@/features/notifications/pushTypes';

// Push is a native feature (React Native Firebase). The web build has none: every call is a no-op.

export const pushSupported = false;
export const hasPushPermission = (): Promise<boolean> => Promise.resolve(false);
export const requestPushPermission = (): Promise<boolean> => Promise.resolve(false);
export const getPushToken = (): Promise<string | null> => Promise.resolve(null);
export const deletePushToken = (): Promise<void> => Promise.resolve();
export const onPushTokenRefresh: PushEvents['onTokenRefresh'] = () => () => undefined;
export const onPushMessage: PushEvents['onMessage'] = () => () => undefined;
export const onPushOpened: PushEvents['onOpened'] = () => () => undefined;
export const getInitialPush = (): Promise<null> => Promise.resolve(null);
