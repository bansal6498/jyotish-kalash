import { useState, type ChangeEvent, type CSSProperties, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/AppText';
import { clampDate, fromInputValue, toInputValue } from '@/components/dateInputValue';
import { useLanguage } from '@/components/useLanguage';
import { colors, radius, spacing, touchTarget } from '@/theme';
import { fontFamily } from '@/theme/typography';
import type { DateTimePickRequest } from '@/components/DateTimePickerSheet';

export type { DateTimePickRequest } from '@/components/DateTimePickerSheet';

interface PendingPick extends DateTimePickRequest {
  current: Date;
}

/**
 * Web version of the date/time picker: the same bottom sheet with Cancel / Done as on iOS, holding
 * the browser's own <input type="date"> or <input type="time"> (iOS Safari shows its wheel for it).
 */
export function useDateTimePicker(): {
  open: (request: DateTimePickRequest) => void;
  sheet: ReactNode;
} {
  const [pending, setPending] = useState<PendingPick | null>(null);

  const open = (request: DateTimePickRequest) => setPending({ ...request, current: request.value });

  const sheet = (
    <PickerSheet
      pending={pending}
      onChange={(current) => setPending((p) => (p ? { ...p, current } : p))}
      onCancel={() => setPending(null)}
      onDone={() => {
        if (pending) {
          pending.onPick(clampDate(pending.current, pending.minimumDate, pending.maximumDate));
        }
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
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const language = useLanguage();

  const inputStyle: CSSProperties = {
    fontFamily: fontFamily(language, 'medium'),
    fontSize: 20,
    color: colors.text,
    backgroundColor: colors.surfaceMuted,
    border: `1px solid ${colors.border}`,
    borderRadius: radius.md,
    padding: `${String(spacing.sm)}px ${String(spacing.md)}px`,
    minHeight: touchTarget,
    width: '100%',
    boxSizing: 'border-box',
    accentColor: colors.gold,
    colorScheme: 'light',
  };

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    if (!pending) return;
    const next = fromInputValue(pending.mode, event.target.value, pending.current);
    if (next) onChange(next);
  };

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
          <View style={styles.body}>
            <input
              type={pending.mode}
              aria-label={
                pending.mode === 'date'
                  ? t('birthProfile.selectDate')
                  : t('birthProfile.selectTime')
              }
              value={toInputValue(pending.mode, pending.current)}
              {...(pending.mode === 'date' && pending.minimumDate
                ? { min: toInputValue('date', pending.minimumDate) }
                : {})}
              {...(pending.mode === 'date' && pending.maximumDate
                ? { max: toInputValue('date', pending.maximumDate) }
                : {})}
              lang={language === 'hi' ? 'hi-IN' : 'en-IN'}
              onChange={handleChange}
              style={inputStyle}
            />
          </View>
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
  body: { padding: spacing.lg },
  button: { minHeight: touchTarget, justifyContent: 'center', paddingHorizontal: spacing.sm },
  pressed: { opacity: 0.6 },
});
