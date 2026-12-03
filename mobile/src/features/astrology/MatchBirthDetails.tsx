import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import type { BirthInput, MatchResult } from '@/features/astrology/types';
import { formatDisplayDate, formatDisplayTime } from '@/lib/dates';
import { colors, radius, spacing } from '@/theme';

type MatchPerson = MatchResult['boy'];

interface MatchBirthDetailsProps {
  boy: BirthInput;
  girl: BirthInput;
  result: MatchResult;
}

function coordinates(latitude: number, longitude: number): string {
  const lat = `${Math.abs(latitude).toFixed(2)}°${latitude >= 0 ? 'N' : 'S'}`;
  const lon = `${Math.abs(longitude).toFixed(2)}°${longitude >= 0 ? 'E' : 'W'}`;
  return `${lat}, ${lon}`;
}

/** Birth details of both people side by side: one row per detail, a column each for boy and girl. */
export function MatchBirthDetails({ boy, girl, result }: MatchBirthDetailsProps) {
  const { t, i18n } = useTranslation();
  const language = i18n.language;

  const rows: { label: string; value: (input: BirthInput, person: MatchPerson) => string }[] = [
    { label: t('matching.name'), value: (b) => b.name },
    { label: t('matching.date'), value: (b) => formatDisplayDate(b.birthDate, language) },
    {
      label: t('matching.time'),
      value: (b) =>
        b.birthTime ? formatDisplayTime(b.birthTime, language) : t('matching.timeNotKnown'),
    },
    { label: t('matching.place'), value: (b) => b.placeName },
    { label: t('profile.gender'), value: (b) => t(`profile.genders.${b.gender}`) },
    { label: t('matching.coordinates'), value: (b) => coordinates(b.latitude, b.longitude) },
    { label: t('matching.timeZone'), value: (b) => b.timeZoneId },
    { label: t('kundli.moonSign'), value: (_, p) => t(`astro.sign.${p.moonSign}`) },
    {
      label: t('kundli.nakshatra'),
      value: (_, p) =>
        t('kundli.padaValue', {
          nakshatra: t(`astro.nakshatra.${p.nakshatra}`),
          pada: p.pada,
        }),
    },
    {
      label: t('kundli.manglik'),
      value: (_, p) => (p.manglik.isManglik ? t('kundli.manglikYes') : t('kundli.manglikNo')),
    },
  ];

  return (
    <View style={styles.table}>
      <View style={[styles.row, styles.headRow]}>
        <View style={styles.labelCell} />
        <AppText weight="bold" style={styles.valueCell}>
          {t('matching.boy')}
        </AppText>
        <AppText weight="bold" style={styles.valueCell}>
          {t('matching.girl')}
        </AppText>
      </View>
      {rows.map((row, i) => (
        <View key={row.label} style={[styles.row, i % 2 === 0 && styles.striped]} accessible>
          <AppText weight="bold" style={styles.labelCell}>
            {row.label}
          </AppText>
          <AppText style={styles.valueCell}>{row.value(boy, result.boy)}</AppText>
          <AppText style={styles.valueCell}>{row.value(girl, result.girl)}</AppText>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  table: {
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    backgroundColor: colors.surface,
  },
  row: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  headRow: { backgroundColor: colors.primarySoft },
  striped: { backgroundColor: colors.surfaceMuted },
  labelCell: { flex: 1 },
  valueCell: { flex: 1.2 },
});
