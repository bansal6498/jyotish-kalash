import type { AlertButton } from 'react-native';

/**
 * react-native-web's Alert.alert does nothing, which would silently skip every confirmation
 * (logout, delete, cancel booking). The browser's own dialogs stand in: confirm() when there is
 * an action to run, alert() when there is only an OK/cancel button. confirm() shows the browser's
 * own OK / Cancel labels; with several actions the first non-cancel one is offered.
 */
export function showAlert(title: string, message?: string, buttons?: AlertButton[]): void {
  const text = message ? `${title}\n\n${message}` : title;
  const actions = (buttons ?? []).filter((b) => b.style !== 'cancel');
  const cancel = (buttons ?? []).find((b) => b.style === 'cancel');
  const action = actions[0];

  if (!action || (buttons?.length ?? 0) <= 1) {
    window.alert(text);
    (action ?? cancel)?.onPress?.();
    return;
  }
  if (window.confirm(text)) action.onPress?.();
  else cancel?.onPress?.();
}
