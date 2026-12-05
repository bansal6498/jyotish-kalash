import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import type { BirthInput, MatchResult } from '@/features/astrology/types';
import { formatDisplayDate, formatDisplayTime } from '@/lib/dates';
import { colors } from '@/theme';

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

type Row = { label: string; value: (input: BirthInput, astro: BirthAstro) => string };

/** Birth details in two titled tables (entered details, then the chart's facts); one column per person. */
export function BirthDetailsTable({ columns }: { columns: readonly BirthColumn[] }) {
  const { t, i18n } = useTranslation();
  const language = i18n.language;

  const basic: Row[] = [
    { label: t('matching.name'), value: (b) => b.name },
    { label: t('profile.gender'), value: (b) => t(`profile.genders.${b.gender}`) },
    { label: t('matching.date'), value: (b) => formatDisplayDate(b.birthDate, language) },
    {
      label: t('matching.time'),
      value: (b) =>
        b.birthTime ? formatDisplayTime(b.birthTime, language) : t('matching.timeNotKnown'),
    },
    { label: t('matching.place'), value: (b) => b.placeName },
    { label: t('matching.coordinates'), value: (b) => coordinates(b.latitude, b.longitude) },
    { label: t('matching.timeZone'), value: (b) => b.timeZoneId },
  ];
  const astro: Row[] = [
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

  const headings = columns.some((c) => c.heading) ? columns.map((c) => c.heading ?? '') : undefined;
  const values = (rows: Row[]): DetailRow[] =>
    rows.map((row) => ({
      label: row.label,
      values: columns.map((c) => row.value(c.input, c.astro)),
    }));
  return (
    <View style={styles.groups}>
      <DetailTable
        title={t('kundli.groupBasic')}
        dot={colors.gold}
        headings={headings}
        rows={values(basic)}
      />
      <DetailTable
        title={t('kundli.groupChart')}
        dot="#3FA483"
        headings={headings}
        rows={values(astro)}
      />
    </View>
  );
}

export interface DetailRow {
  label: string;
  /** One value per column. */
  values: readonly string[];
}

/** A titled table (coloured dot + gold overline): label column, then one value column per person. */
export function DetailTable({
  title,
  dot,
  headings,
  rows,
  children,
}: {
  title: string;
  dot: string;
  /** Column headings (Boy / Girl); none for a single person. */
  headings?: readonly string[] | undefined;
  rows: readonly DetailRow[];
  /** Shown instead of the table, e.g. while it loads. */
  children?: ReactNode;
}) {
  const columns = Math.max(headings?.length ?? 1, 1);
  // One person: label column 44 %; side by side, all columns share the width.
  const labelStyle = columns > 1 ? styles.valueCell : styles.labelCell;
  return (
    <View style={styles.group}>
      <View style={styles.groupTitle}>
        <View style={[styles.dot, { backgroundColor: dot }]} />
        <AppText
          size={13}
          weight="bold"
          color="goldDeep"
          style={styles.overline}
          accessibilityRole="header"
        >
          {title}
        </AppText>
      </View>
      {children ?? (
        <View style={styles.table}>
          {headings && (
            <View style={[styles.row, styles.headRow]}>
              <View style={labelStyle} />
              {headings.map((heading, i) => (
                <AppText key={i} size={14.5} weight="bold" style={styles.valueCell}>
                  {heading}
                </AppText>
              ))}
            </View>
          )}
          {rows.map((row, i) => (
            <View
              key={row.label}
              style={[
                styles.row,
                i % 2 === 1 && styles.striped,
                i < rows.length - 1 && styles.divider,
              ]}
              accessible
            >
              <AppText size={14.5} weight="medium" color="inkMuted" style={labelStyle}>
                {row.label}
              </AppText>
              {row.values.map((value, j) => (
                <AppText key={j} size={14.5} weight="bold" style={styles.valueCell}>
                  {value}
                </AppText>
              ))}
            </View>
          ))}
        </View>
      )}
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
  groups: { gap: 16 },
  group: { gap: 8 },
  groupTitle: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  overline: { letterSpacing: 1, textTransform: 'uppercase' },
  table: {
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    overflow: 'hidden',
    backgroundColor: colors.surface,
  },
  row: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  divider: { borderBottomWidth: 1, borderBottomColor: colors.rowDivider },
  headRow: {
    backgroundColor: colors.goldWash,
    borderBottomWidth: 1,
    borderBottomColor: colors.rowDivider,
  },
  striped: { backgroundColor: colors.rowStripe },
  labelCell: { flexBasis: '44%', flexGrow: 0, flexShrink: 0 },
  valueCell: { flex: 1 },
});
