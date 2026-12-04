import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import type { BirthInput, MatchResult } from '@/features/astrology/types';
import { formatDisplayDate, formatDisplayTime } from '@/lib/dates';
import { colors, radius, spacing } from '@/theme';

/** The calculated facts shown under the entered details (from a match person or a Kundli chart). */
type BirthAstro = Pick<MatchResult['boy'], 'moonSign' | 'nakshatra' | 'pada' | 'manglik'>;

interface BirthColumn {
  /** Column heading (Boy / Girl); a single column without one shows no heading row. */
  heading?: string;
  input: BirthInput;
  astro: BirthAstro;
}

function coordinates(latitude: number, longitude: number): string {
  const lat = `${Math.abs(latitude).toFixed(2)}°${latitude >= 0 ? 'N' : 'S'}`;
  const lon = `${Math.abs(longitude).toFixed(2)}°${longitude >= 0 ? 'E' : 'W'}`;
  return `${lat}, ${lon}`;
}

/** Birth details table: one row per detail, one column per person. */
export function BirthDetailsTable({ columns }: { columns: readonly BirthColumn[] }) {
  const { t, i18n } = useTranslation();
  const language = i18n.language;

  const rows: { label: string; value: (input: BirthInput, astro: BirthAstro) => string }[] = [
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
    { label: t('kundli.moonSign'), value: (_, a) => t(`astro.sign.${a.moonSign}`) },
    {
      label: t('kundli.nakshatra'),
      value: (_, a) =>
        t('kundli.padaValue', {
          nakshatra: t(`astro.nakshatra.${a.nakshatra}`),
          pada: a.pada,
        }),
    },
    {
      label: t('kundli.manglik'),
      value: (_, a) => (a.manglik.isManglik ? t('kundli.manglikYes') : t('kundli.manglikNo')),
    },
  ];
  const showHeadings = columns.some((c) => c.heading);

  return (
    <View style={styles.table}>
      {showHeadings && (
        <View style={[styles.row, styles.headRow]}>
          <View style={styles.labelCell} />
          {columns.map((c, i) => (
            <AppText key={i} weight="bold" style={styles.valueCell}>
              {c.heading}
            </AppText>
          ))}
        </View>
      )}
      {rows.map((row, i) => (
        <View key={row.label} style={[styles.row, i % 2 === 0 && styles.striped]} accessible>
          <AppText weight="bold" style={styles.labelCell}>
            {row.label}
          </AppText>
          {columns.map((c, j) => (
            <AppText key={j} style={styles.valueCell}>
              {row.value(c.input, c.astro)}
            </AppText>
          ))}
        </View>
      ))}
    </View>
  );
}

/** Birth details of both people in a match side by side. */
export function MatchBirthDetails({
  boy,
  girl,
  result,
}: {
  boy: BirthInput;
  girl: BirthInput;
  result: MatchResult;
}) {
  const { t } = useTranslation();
  return (
    <BirthDetailsTable
      columns={[
        { heading: t('matching.boy'), input: boy, astro: result.boy },
        { heading: t('matching.girl'), input: girl, astro: result.girl },
      ]}
    />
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
