import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { BottomSheet } from '@/features/astrology/kundli-form/BottomSheet';
import { TypeBox } from '@/features/astrology/kundli-form/TypeBox';
import {
  WheelColumn,
  WheelFrame,
  type WheelOption,
} from '@/features/astrology/kundli-form/WheelPicker';
import { isFutureDate, toIsoDate } from '@/lib/dates';

const MIN_YEAR = 1900;
const DEFAULT_DATE = { day: 1, month: 1, year: 1990 };

const pad = (n: number) => String(n).padStart(2, '0');
const daysIn = (month: number, year: number) => new Date(year, month, 0).getDate();
const locale = (language: string) => (language === 'hi' ? 'hi-IN' : 'en-IN');

function parse(value: string | null) {
  if (!value) return DEFAULT_DATE;
  const [year = 1990, month = 1, day = 1] = value.split('-').map(Number);
  return { day, month, year };
}

interface DateSheetProps {
  visible: boolean;
  /** YYYY-MM-DD */
  value: string | null;
  onClose: () => void;
  onSave: (value: string) => void;
}

/** Date of birth as day / month / year wheels, or typed in. Future dates are refused. */
export function DateSheet({ visible, value, onClose, onSave }: DateSheetProps) {
  const { t, i18n } = useTranslation();
  const [date, setDate] = useState(() => parse(value));
  const [typing, setTyping] = useState(false);
  const [typed, setTyped] = useState({ day: '', month: '', year: '' });

  const thisYear = new Date().getFullYear();
  const years = useMemo<WheelOption<number>[]>(
    () =>
      Array.from({ length: thisYear - MIN_YEAR + 1 }, (_, i) => ({
        value: MIN_YEAR + i,
        label: String(MIN_YEAR + i),
      })),
    [thisYear],
  );
  const months = useMemo<WheelOption<number>[]>(
    () =>
      Array.from({ length: 12 }, (_, i) => ({
        value: i + 1,
        label: new Date(2000, i, 1).toLocaleDateString(locale(i18n.language), { month: 'short' }),
      })),
    [i18n.language],
  );
  const days = useMemo<WheelOption<number>[]>(
    () =>
      Array.from({ length: daysIn(date.month, date.year) }, (_, i) => ({
        value: i + 1,
        label: String(i + 1),
      })),
    [date.month, date.year],
  );

  const update = (patch: Partial<typeof date>) =>
    setDate((d) => {
      const next = { ...d, ...patch };
      return { ...next, day: Math.min(next.day, daysIn(next.month, next.year)) };
    });

  // Typed date, or null while it is incomplete or not a real date.
  const typedDate = (() => {
    const day = Number(typed.day);
    const month = Number(typed.month);
    const year = Number(typed.year);
    if (!typed.day || !typed.month || typed.year.length !== 4) return null;
    if (month < 1 || month > 12 || year < MIN_YEAR || day < 1 || day > daysIn(month, year))
      return null;
    return { day, month, year };
  })();

  const current = typing ? typedDate : date;
  const iso = current ? toIsoDate(new Date(current.year, current.month - 1, current.day)) : null;
  const future = iso !== null && isFutureDate(iso);

  const summary =
    current && !future
      ? new Date(current.year, current.month - 1, current.day).toLocaleDateString(
          locale(i18n.language),
          { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' },
        )
      : null;

  return (
    <BottomSheet
      visible={visible}
      title={t('kundliForm.dateSheet.title')}
      subtitle={t(typing ? 'kundliForm.dateSheet.typeSubtitle' : 'kundliForm.dateSheet.subtitle')}
      action={{
        label: t(typing ? 'kundliForm.useWheel' : 'kundliForm.typeInstead'),
        onPress: () => {
          if (typing && typedDate) setDate(typedDate);
          if (!typing)
            setTyped({ day: pad(date.day), month: pad(date.month), year: String(date.year) });
          setTyping(!typing);
        },
      }}
      onClose={onClose}
      confirmLabel={t('kundliForm.dateSheet.save')}
      confirmDisabled={iso === null || future}
      onConfirm={() => {
        if (iso && !future) onSave(iso);
      }}
    >
      {typing ? (
        <View style={styles.typeRow}>
          <TypeBox
            label={t('kundliForm.dateSheet.day')}
            placeholder="DD"
            maxLength={2}
            value={typed.day}
            onChangeText={(day) => setTyped((v) => ({ ...v, day }))}
            autoFocus
          />
          <TypeBox
            label={t('kundliForm.dateSheet.month')}
            placeholder="MM"
            maxLength={2}
            value={typed.month}
            onChangeText={(month) => setTyped((v) => ({ ...v, month }))}
          />
          <TypeBox
            label={t('kundliForm.dateSheet.year')}
            placeholder="YYYY"
            maxLength={4}
            value={typed.year}
            onChangeText={(year) => setTyped((v) => ({ ...v, year }))}
            wide
          />
        </View>
      ) : (
        <WheelFrame
          headings={[
            t('kundliForm.dateSheet.day'),
            t('kundliForm.dateSheet.month'),
            t('kundliForm.dateSheet.year'),
          ]}
        >
          <WheelColumn
            options={days}
            value={date.day}
            loop
            onChange={(day) => update({ day })}
            accessibilityLabel={t('kundliForm.dateSheet.day')}
          />
          <WheelColumn
            options={months}
            value={date.month}
            loop
            onChange={(month) => update({ month })}
            accessibilityLabel={t('kundliForm.dateSheet.month')}
          />
          <WheelColumn
            options={years}
            value={date.year}
            onChange={(year) => update({ year })}
            accessibilityLabel={t('kundliForm.dateSheet.year')}
          />
        </WheelFrame>
      )}
      {future ? (
        <AppText variant="caption" color="error" align="center" accessibilityLiveRegion="polite">
          {t('validation.futureDate')}
        </AppText>
      ) : summary ? (
        <AppText variant="caption" color="inkMuted" align="center" accessibilityLiveRegion="polite">
          {t('kundliForm.selected')}{' '}
          <AppText variant="caption" weight="bold" color="ink">
            {summary}
          </AppText>
        </AppText>
      ) : (
        <AppText variant="caption" color="inkMuted" align="center">
          {t('kundliForm.dateSheet.invalid')}
        </AppText>
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  typeRow: { flexDirection: 'row', gap: 10 },
});
