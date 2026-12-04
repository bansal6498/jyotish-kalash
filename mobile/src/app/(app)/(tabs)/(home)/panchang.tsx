import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { useDateTimePicker } from '@/components/DateTimePickerSheet';
import { AppText } from '@/components/AppText';
import { Card } from '@/components/Card';
import { Header } from '@/components/Header';
import { Screen } from '@/components/Screen';
import { ErrorState, LoadingState } from '@/components/StateViews';
import { usePanchang } from '@/features/astrology/api';
import { tithiKey } from '@/features/astrology/labels';
import { wallDate, wallTime, type Panchang, type TimeWindow } from '@/features/astrology/types';
import { useEffectivePanchangPlace } from '@/features/astrology/usePanchangPlace';
import { PlaceField } from '@/features/places/PlaceField';
import { addDays, formatDisplayDate, fromIsoDate, toIsoDate } from '@/lib/dates';
import { errorMessage } from '@/lib/errors';
import { colors, spacing, touchTarget } from '@/theme';

export default function PanchangScreen() {
  const { t, i18n } = useTranslation();
  const picker = useDateTimePicker();
  const [date, setDate] = useState(() => toIsoDate(new Date()));
  const { place, setPlace } = useEffectivePanchangPlace();
  const [editingPlace, setEditingPlace] = useState(false);
  const query = usePanchang(date, place);

  return (
    <Screen
      header={<Header title={t('panchang.title')} />}
      refreshing={query.isRefetching}
      onRefresh={() => void query.refetch()}
    >
      {place === null || editingPlace ? (
        <View style={styles.group}>
          <PlaceField
            label={t('panchang.place')}
            value={null}
            onChange={(picked) => {
              if (picked) {
                setPlace(picked);
                setEditingPlace(false);
              }
            }}
          />
          <AppText variant="caption" color="textMuted">
            {t('panchang.placeHint')}
          </AppText>
        </View>
      ) : (
        <PlaceRow name={place.placeName} onChange={() => setEditingPlace(true)} />
      )}

      <View style={styles.dateRow}>
        <IconButton
          icon="chevron-back"
          label={t('panchang.prevDay')}
          onPress={() => setDate((d) => addDays(d, -1))}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityHint={t('panchang.pickDate')}
          style={styles.dateButton}
          onPress={() =>
            picker.open({
              mode: 'date',
              value: fromIsoDate(date),
              minimumDate: new Date(1900, 0, 1),
              maximumDate: new Date(2100, 11, 31),
              onPick: (picked) => setDate(toIsoDate(picked)),
            })
          }
        >
          <Ionicons name="calendar-outline" size={20} color={colors.primary} />
          <AppText weight="medium">{formatDisplayDate(date, i18n.language)}</AppText>
        </Pressable>
        <IconButton
          icon="chevron-forward"
          label={t('panchang.nextDay')}
          onPress={() => setDate((d) => addDays(d, 1))}
        />
      </View>

      {place !== null &&
        (query.data === undefined ? (
          query.isError ? (
            <ErrorState
              message={errorMessage(query.error, t)}
              onRetry={() => void query.refetch()}
            />
          ) : (
            <LoadingState />
          )
        ) : (
          <PanchangDetails panchang={query.data} placeName={place.placeName} />
        ))}
      {picker.sheet}
    </Screen>
  );
}

function PlaceRow({ name, onChange }: { name: string; onChange: () => void }) {
  const { t } = useTranslation();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${t('panchang.place')}: ${name}`}
      accessibilityHint={t('panchang.choosePlace')}
      onPress={onChange}
      style={styles.placeRow}
    >
      <Ionicons name="location" size={20} color={colors.primary} />
      <AppText style={styles.flex}>{name}</AppText>
      <AppText variant="label" color="primary">
        {t('common.change')}
      </AppText>
    </Pressable>
  );
}

function IconButton({
  icon,
  label,
  onPress,
}: {
  icon: 'chevron-back' | 'chevron-forward';
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={styles.iconButton}
    >
      <Ionicons name={icon} size={24} color={colors.text} />
    </Pressable>
  );
}

function Row({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <View style={styles.row} accessible>
      <AppText variant="label" color="textMuted" style={styles.rowLabel}>
        {label}
      </AppText>
      <View style={styles.flex}>
        <AppText weight="medium">{value}</AppText>
        {detail !== undefined && (
          <AppText variant="caption" color="textMuted">
            {detail}
          </AppText>
        )}
      </View>
    </View>
  );
}

function PanchangDetails({ panchang: p, placeName }: { panchang: Panchang; placeName: string }) {
  const { t } = useTranslation();
  const until = (iso: string | null) => {
    if (iso === null) return undefined;
    const time = wallTime(iso);
    return wallDate(iso) > p.date
      ? t('panchang.untilNextDay', { time })
      : t('panchang.until', { time });
  };
  const range = (w: TimeWindow) =>
    t('panchang.range', { from: wallTime(w.start), to: wallTime(w.end) });
  const month = t(`astro.month.${p.lunarMonth}`);

  return (
    <>
      <Card>
        <Row label={t('panchang.vara')} value={t(`astro.weekday.${p.vara}`)} />
        <Row label={t('panchang.sunrise')} value={wallTime(p.sunrise)} />
        <Row label={t('panchang.sunset')} value={wallTime(p.sunset)} />
      </Card>

      <Card>
        <Row
          label={t('panchang.tithi')}
          value={t(`astro.tithi.${tithiKey(p.tithi.number)}`)}
          detail={until(p.tithi.endsAt)}
        />
        <Row
          label={t('panchang.nakshatra')}
          value={t(`astro.nakshatra.${p.nakshatra.nakshatra}`)}
          detail={until(p.nakshatra.endsAt)}
        />
        <Row
          label={t('panchang.yoga')}
          value={t(`astro.yoga.${p.yoga}`)}
          detail={t('panchang.atSunrise')}
        />
        <Row
          label={t('panchang.karana')}
          value={t(`astro.karana.${p.karana}`)}
          detail={t('panchang.atSunrise')}
        />
        <Row label={t('panchang.paksha')} value={t(`astro.paksha.${p.paksha}`)} />
        <Row
          label={t('panchang.month')}
          value={p.isAdhikaMonth ? t('panchang.adhika', { month }) : month}
        />
      </Card>

      <Card>
        <AppText variant="heading" accessibilityRole="header">
          {t('panchang.auspicious')}
        </AppText>
        <Row
          label={t('panchang.abhijit')}
          value={p.abhijit ? range(p.abhijit) : t('panchang.abhijitNone')}
        />
      </Card>

      <Card>
        <AppText variant="heading" accessibilityRole="header">
          {t('panchang.inauspicious')}
        </AppText>
        <Row label={t('panchang.rahuKaal')} value={range(p.rahuKaal)} />
        <Row label={t('panchang.yamaganda')} value={range(p.yamaganda)} />
        <Row label={t('panchang.gulika')} value={range(p.gulika)} />
      </Card>

      <AppText variant="caption" color="textMuted" align="center">
        {t('panchang.timesNote', { place: placeName })}
      </AppText>
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  group: { gap: spacing.xs },
  placeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: touchTarget,
  },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  dateButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    minHeight: touchTarget,
  },
  iconButton: {
    width: touchTarget,
    height: touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: { flexDirection: 'row', gap: spacing.md, paddingVertical: spacing.xs },
  rowLabel: { width: 112 },
});
