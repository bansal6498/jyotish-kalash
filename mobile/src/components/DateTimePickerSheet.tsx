import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/AppText';
import { colors, radius, spacing, touchTarget } from '@/theme';

export interface DateTimePickRequest {
  mode: 'date' | 'time';
  /** Value the picker starts on. */
  value: Date;
  minimumDate?: Date;
  maximumDate?: Date;
  onPick: (value: Date) => void;
}

interface PendingPick extends DateTimePickRequest {
  current: Date;
}

/**
 * Opens a date or time picker on both platforms.
 *
 * Android shows its native dialog. iOS has no dialog API, so the picker is shown as a wheel in a
 * bottom sheet with Cancel / Done; render the returned `sheet` once in the component.
 */
export function useDateTimePicker(): {
  open: (request: DateTimePickRequest) => void;
  sheet: ReactNode;
} {
  const [pending, setPending] = useState<PendingPick | null>(null);

  const open = (request: DateTimePickRequest) => {
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        mode: request.mode,
        value: request.value,
        ...(request.minimumDate ? { minimumDate: request.minimumDate } : {}),
        ...(request.maximumDate ? { maximumDate: request.maximumDate } : {}),
        ...(request.mode === 'time' ? { is24Hour: false } : {}),
        onValueChange: (_event, date) => request.onPick(date),
      });
      return;
    }
    setPending({ ...request, current: request.value });
  };

  const sheet =
    Platform.OS === 'android' ? null : (
      <PickerSheet
        pending={pending}
        onChange={(current) => setPending((p) => (p ? { ...p, current } : p))}
        onCancel={() => setPending(null)}
        onDone={() => {
          if (pending) pending.onPick(pending.current);
          setPending(null);
        }}
      />
    );

  return { open, sheet };
}

interface PickerSheetProps {
  pending: PendingPick | null;
  onChange: (value: Date) => void;
  onCancel: () => void;
  onDone: () => void;
}

function PickerSheet({ pending, onChange, onCancel, onDone }: PickerSheetProps) {
  const { t, i18n } = useTranslation();
  const insets = useSafeAreaInsets();

  return (
    <Modal visible={pending !== null} transparent animationType="fade" onRequestClose={onCancel}>
      <Pressable
        style={styles.backdrop}
        accessibilityRole="button"
        accessibilityLabel={t('common.cancel')}
        onPress={onCancel}
      />
      {pending && (
        <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.md }]}>
          <View style={styles.toolbar}>
            <SheetButton label={t('common.cancel')} onPress={onCancel} />
            <SheetButton label={t('common.done')} onPress={onDone} bold />
          </View>
          <DateTimePicker
            mode={pending.mode}
            display="spinner"
            value={pending.current}
            {...(pending.minimumDate ? { minimumDate: pending.minimumDate } : {})}
            {...(pending.maximumDate ? { maximumDate: pending.maximumDate } : {})}
            locale={i18n.language === 'hi' ? 'hi-IN' : 'en-IN'}
            themeVariant="light"
            textColor={colors.text}
            onValueChange={(_event, date) => onChange(date)}
          />
        </View>
      )}
    </Modal>
  );
}

function SheetButton({
  label,
  onPress,
  bold,
}: {
  label: string;
  onPress: () => void;
  bold?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      hitSlop={spacing.sm}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
    >
      <AppText color="primary" weight={bold ? 'bold' : 'medium'}>
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.35)' },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
  },
  toolbar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  button: { minHeight: touchTarget, justifyContent: 'center', paddingHorizontal: spacing.sm },
  pressed: { opacity: 0.6 },
});
