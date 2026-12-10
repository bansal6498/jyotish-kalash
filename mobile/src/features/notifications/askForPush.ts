import i18n from '@/i18n';
import { showAlert } from '@/lib/alert';
import { pushSupported } from '@/features/notifications/push';
import { usePreferences } from '@/stores/preferences';
import { usePush } from '@/stores/push';

/**
 * After the user's first paid booking, once: explain what notifications are for, then show the
 * system prompt if they agree. Not on first launch, and never again after "Not now" (they can
 * turn notifications on in Settings).
 */
export async function askForPushAfterBooking(): Promise<void> {
  if (!pushSupported) return;
  const { pushPrompted, setPushPrompted } = usePreferences.getState();
  if (pushPrompted) return;
  await usePush.getState().refresh();
  if (usePush.getState().granted) return;
  setPushPrompted(true);
  showAlert(i18n.t('push.promptTitle'), i18n.t('push.promptMessage'), [
    { text: i18n.t('push.notNow'), style: 'cancel' },
    { text: i18n.t('push.turnOn'), onPress: () => void usePush.getState().request() },
  ]);
}
