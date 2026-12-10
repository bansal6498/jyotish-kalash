import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { showToast } from '@/components/Toast';
import { markNotificationRead, notificationKeys } from '@/features/notifications/api';
import { getInitialPush, onPushMessage, onPushOpened } from '@/features/notifications/push';
import type { PushPayload } from '@/features/notifications/pushTypes';
import { notificationTarget } from '@/features/notifications/targets';
import { usePendingNotification } from '@/stores/pendingNotification';
import { useSession } from '@/stores/session';

/**
 * Root level (always mounted). Turns the three ways a notification reaches the app into one:
 * - app killed, user taps it: Firebase hands over the message at start (getInitialPush);
 * - app in the background, user taps it: onPushOpened;
 * - app open: no system notification, so show a toast and refresh the inbox badge.
 * A tap only records where to go; useOpenPendingNotification (signed-in area) goes there.
 */
export function useNotificationTaps() {
  const queryClient = useQueryClient();

  useEffect(() => {
    const remember = (payload: PushPayload) => {
      if (payload.path) {
        usePendingNotification
          .getState()
          .set({ path: payload.path, notificationId: payload.notificationId });
      }
    };

    let cancelled = false;
    void getInitialPush().then((payload) => {
      if (payload && !cancelled) remember(payload);
    });
    const stopOpened = onPushOpened(remember);
    const stopMessage = onPushMessage((payload) => {
      void queryClient.invalidateQueries({ queryKey: notificationKeys.all });
      // A failed payment already shows its own state on the booking screen.
      if (payload.type === 'paymentFailed') return;
      const text = [payload.title, payload.body].filter(Boolean).join(': ');
      if (text) showToast(text, 'info');
    });
    const stopState = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void queryClient.invalidateQueries({ queryKey: notificationKeys.unread });
      }
    });

    return () => {
      cancelled = true;
      stopOpened();
      stopMessage();
      stopState.remove();
    };
  }, [queryClient]);

  // Logged out (or guest): there is nothing to open, and a stale target must not fire after the
  // next login.
  const status = useSession((s) => s.status);
  useEffect(() => {
    if (status === 'signedOut') usePendingNotification.getState().clear();
  }, [status]);
}

/**
 * Signed-in area. Opens the screen a tapped notification asked for, and marks the entry read.
 * Runs when the area has mounted (after sign-in and, for a first start, profile setup).
 */
export function useOpenPendingNotification(ready: boolean) {
  const queryClient = useQueryClient();
  const target = usePendingNotification((s) => s.target);

  useEffect(() => {
    if (!ready || !target) return;
    usePendingNotification.getState().clear();
    const href = notificationTarget(target.path);
    if (!href) return;
    // Let the navigator finish mounting (cold start) before pushing onto it.
    const timer = setTimeout(() => {
      router.push(href);
      if (target.notificationId) {
        void markNotificationRead(target.notificationId)
          .catch(() => undefined)
          .finally(() => queryClient.invalidateQueries({ queryKey: notificationKeys.all }));
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [ready, target, queryClient]);
}
