import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { AppText } from '@/components/AppText';
import { ErrorState, LoadingState } from '@/components/StateViews';
import { useBirthChart } from '@/features/astrology/api';
import { NorthIndianChart } from '@/features/astrology/NorthIndianChart';
import type { BirthInput } from '@/features/astrology/types';
import { Gradient, SerifText } from '@/features/home/ui';
import { colors } from '@/theme';

/** Lagna chart (D1) of the boy and the girl, one under the other. */
export function MatchCharts({ boy, girl }: { boy: BirthInput; girl: BirthInput }) {
  const { t } = useTranslation();
  return (
    <View style={styles.stack}>
      <PersonChart role={t('matching.boy')} birth={boy} />
      <PersonChart role={t('matching.girl')} birth={girl} />
    </View>
  );
}

function PersonChart({ role, birth }: { role: string; birth: BirthInput }) {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const query = useBirthChart(birth);
  const chart = query.data?.chart;
  const d1 = chart?.vargas.find((v) => v.varga === 'd1');
  const retrograde = useMemo(
    () => new Set(chart?.planets.filter((p) => p.isRetrograde).map((p) => p.planet)),
    [chart?.planets],
  );
  // Screen padding 20 + card padding 16 on each side.
  const size = Math.min(width - 72, 340);
  const title = t('matching.chartTitle', { name: birth.name });

  return (
    <View style={styles.card}>
      <Gradient colors={['#FFFDF8', '#FBF6EA', '#F5EEDD']} angle={160} />
      <View style={styles.head}>
        <AppText size={12.5} weight="bold" color="goldText" align="center">
          {role}
        </AppText>
        <SerifText size={19} accessibilityRole="header">
          {birth.name}
        </SerifText>
      </View>
      {d1 ? (
        <>
          <NorthIndianChart
            lagna={d1.lagna}
            placements={d1.planets}
            retrograde={retrograde}
            label={title}
            size={size}
          />
          <AppText size={12} color="inkMuted" align="center">
            <AppText size={12} weight="bold" color="saffron">
              {t('astro.ascendantShort')}
            </AppText>
            {` = ${t('kundli.ascendant')}   `}
            <AppText size={12} weight="bold" color="goldText">
              1–12
            </AppText>
            {` = ${t('kundli.signNumber')}`}
          </AppText>
        </>
      ) : query.isError ? (
        <ErrorState message={t('matching.chartError')} onRetry={() => void query.refetch()} />
      ) : (
        <LoadingState />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 14 },
  card: {
    borderRadius: 24,
    padding: 16,
    gap: 10,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    overflow: 'hidden',
    alignItems: 'center',
  },
  head: { alignItems: 'center', gap: 2 },
});
