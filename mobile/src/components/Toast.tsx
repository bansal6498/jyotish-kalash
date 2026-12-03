import { Ionicons } from '@expo/vector-icons';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';
import { AppText } from '@/components/AppText';
import { colors, radius, spacing } from '@/theme';

type ToastType = 'success' | 'error' | 'info';

interface ToastState {
  toast: { id: number; message: string; type: ToastType } | null;
  show: (message: string, type?: ToastType) => void;
  hide: () => void;
}

let nextId = 1;

const useToastStore = create<ToastState>()((set) => ({
  toast: null,
  show: (message, type = 'success') => set({ toast: { id: nextId++, message, type } }),
  hide: () => set({ toast: null }),
}));

/** Show a short message at the bottom of the screen. Callable outside React. */
export const showToast = (message: string, type?: ToastType) =>
  useToastStore.getState().show(message, type);

const DURATION_MS = 3000;

const tones: Record<
  ToastType,
  { icon: 'checkmark-circle' | 'alert-circle' | 'information-circle'; color: string }
> = {
  success: { icon: 'checkmark-circle', color: colors.success },
  error: { icon: 'alert-circle', color: colors.error },
  info: { icon: 'information-circle', color: colors.primary },
};

/** Rendered once in the root layout. */
export function ToastHost() {
  const toast = useToastStore((s) => s.toast);
  const hide = useToastStore((s) => s.hide);
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(hide, DURATION_MS);
    return () => clearTimeout(timer);
  }, [toast, hide]);

  if (!toast) return null;
  const tone = tones[toast.type];
  return (
    <View
      pointerEvents="none"
      style={[styles.container, { bottom: insets.bottom + 72 }]}
      accessibilityLiveRegion="polite"
    >
      <View style={styles.toast}>
        <Ionicons name={tone.icon} size={20} color={tone.color} />
        <AppText color="surface" style={styles.text}>
          {toast.message}
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { position: 'absolute', left: spacing.lg, right: spacing.lg, alignItems: 'center' },
  // Full width, not sized to the text: Android measures Devanagari too narrow and clips the last word.
  toast: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    maxWidth: 480,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.text,
  },
  text: { flex: 1 },
});
