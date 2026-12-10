import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useLanguage } from '@/components/useLanguage';
import { registerRefreshedToken, registerThisDevice } from '@/features/notifications/device';
import { onPushTokenRefresh } from '@/features/notifications/push';
import { useSignedIn } from '@/stores/session';
import { usePush } from '@/stores/push';

/**
 * Keeps the API's record of this phone current while signed in and allowed to show notifications:
 * registers at start, again when the app language changes (pushes are written in that language)
 * and when Firebase issues a new token. Never asks for permission by itself.
 */
export function useRegisterPushDevice() {
  const signedIn = useSignedIn();
  const language = useLanguage();
  const granted = usePush((s) => s.granted);
  const refresh = usePush((s) => s.refresh);

  // The permission can change in the system settings while the app is in the background.
  useEffect(() => {
    void refresh();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refresh();
    });
    return () => subscription.remove();
  }, [refresh]);

  useEffect(() => {
    if (!signedIn || !granted) return;
    // A failure is retried at the next start or language change.
    void registerThisDevice(language).catch(() => undefined);
    return onPushTokenRefresh((token) => {
      void registerRefreshedToken(token, language).catch(() => undefined);
    });
  }, [signedIn, granted, language]);
}
