import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { usePanchang } from '@/features/astrology/api';
import { DetailTable, type DetailRow } from '@/features/astrology/BirthDetailsTable';
import { tithiKey } from '@/features/astrology/labels';
import { panchangDate, tithiAtBirth } from '@/features/astrology/panchangAtBirth';
import { wallTime, type BirthInput, type ChartResult } from '@/features/astrology/types';
import { formatDisplayTime } from '@/lib/dates';
import { colors } from '@/theme';

/** Panchang of the birth day at the birth place, as a table under the birth details. */
export function BirthPanchangTable({ birth, chart }: { birth: BirthInput; chart: ChartResult }) {
  const { t, i18n } = useTranslation();
  const place = {
    placeName: birth.placeName,
    latitude: birth.latitude,
    longitude: birth.longitude,
    timeZoneId: birth.timeZoneId,
  };
  const sameDay = usePanchang(birth.birthDate, place);
  const date = panchangDate(birth, sameDay.data);
  const dayBefore = usePanchang(date, date === birth.birthDate ? null : place);
  const query = date === birth.birthDate ? sameDay : dayBefore;
  const p = query.data;
  const title = t('kundli.groupPanchang');
  const dot = colors.violet;

  if (!p) {
    return (
      <DetailTable title={title} dot={dot} rows={[]}>
        <View style={styles.state}>
          {query.isError ? (
            <>
              <AppText size={14} color="inkMuted" style={styles.flex}>
                {t('kundli.panchangFailed')}
              </AppText>
              <Pressable
                accessibilityRole="button"
                onPress={() => void query.refetch()}
                hitSlop={8}
                style={({ pressed }) => pressed && styles.pressed}
              >
                <AppText size={14} weight="bold" color="goldDeep">
                  {t('common.retry')}
                </AppText>
              </Pressable>
            </>
          ) : (
            <>
              <ActivityIndicator color={colors.goldDeep} />
              <AppText size={14} color="inkMuted">
                {t('common.loading')}
              </AppText>
            </>
          )}
        </View>
      </DetailTable>
    );
  }

  const language = i18n.language;
  const tithi = tithiAtBirth(birth, p);
  const tithiName = t(`astro.tithi.${tithiKey(tithi)}`);
  const atSunrise = (value: string) => t('kundli.atSunriseValue', { value });
  const month = t(`astro.month.${p.lunarMonth}`);
  const time = (iso: string) => formatDisplayTime(wallTime(iso), language);
  const rows: DetailRow[] = [
    { label: t('panchang.vara'), values: [t(`astro.weekday.${p.vara}`)] },
    {
      label: t('panchang.tithi'),
      values: [
        // Purnima and Amavasya already name their paksha.
        tithi === 15 || tithi === 30
          ? tithiName
          : `${t(`astro.paksha.${tithi <= 15 ? 'shukla' : 'krishna'}`)} ${tithiName}`,
      ],
    },
    {
      label: t('panchang.nakshatra'),
      values: [
        t('kundli.padaValue', {
          nakshatra: t(`astro.nakshatra.${chart.moonNakshatra}`),
          pada: chart.moonPada,
        }),
      ],
    },
    { label: t('panchang.yoga'), values: [atSunrise(t(`astro.yoga.${p.yoga}`))] },
    { label: t('panchang.karana'), values: [atSunrise(t(`astro.karana.${p.karana}`))] },
    {
      label: t('panchang.month'),
      values: [p.isAdhikaMonth ? t('panchang.adhika', { month }) : month],
    },
    { label: t('kundli.sunriseSunset'), values: [`${time(p.sunrise)} · ${time(p.sunset)}`] },
  ];
  return <DetailTable title={title} dot={dot} rows={rows} />;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pressed: { opacity: 0.6 },
  state: {
    minHeight: 56,
    paddingHorizontal: 14,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    backgroundColor: colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
});
