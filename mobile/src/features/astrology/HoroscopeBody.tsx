import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { type HoroscopeContent } from '@/features/astrology/types';
import { SerifText } from '@/features/home/ui';
import { formatShortDate } from '@/lib/dates';
import { colors } from '@/theme';

const SECTIONS = ['love', 'career', 'money', 'health'] as const;
const QUARTERS = [
  'horoscope.section.quarter1',
  'horoscope.section.quarter2',
  'horoscope.section.quarter3',
  'horoscope.section.quarter4',
] as const;

/** "yellow" → "Yellow"; Hindi is left as written. */
const capitalise = (s: string) => s.charAt(0).toLocaleUpperCase() + s.slice(1);

function Heading({ children }: { children: string }) {
  return (
    <AppText
      size={11.5}
      weight="bold"
      color="goldDeep"
      style={styles.heading}
      accessibilityRole="header"
    >
      {children}
    </AppText>
  );
}

function Lucky({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.lucky} accessible accessibilityLabel={`${label}: ${value}`}>
      <AppText size={11} weight="medium" color="inkMuted" numberOfLines={1}>
        {label}
      </AppText>
      <AppText size={15} weight="bold" color="ink" numberOfLines={1}>
        {value}
      </AppText>
    </View>
  );
}

/**
 * A horoscope split into sections: overview, lucky number and colour, love, career, money, health, key dates,
 * quarters and the remedy. The rating is not shown.
 */
export function HoroscopeBody({ content }: { content: HoroscopeContent }) {
  const { t, i18n } = useTranslation();
  const colour = content.luckyColour?.trim();
  const hasLucky = content.luckyNumber != null || !!colour;

  return (
    <View style={styles.body}>
      <SerifText size={16} style={styles.text}>
        {content.overview}
      </SerifText>

      {hasLucky && (
        <View style={styles.luckyRow}>
          {content.luckyNumber != null && (
            <Lucky label={t('horoscope.section.luckyNumber')} value={String(content.luckyNumber)} />
          )}
          {colour ? (
            <Lucky label={t('horoscope.section.luckyColour')} value={capitalise(colour)} />
          ) : null}
        </View>
      )}

      {SECTIONS.filter((s) => content[s].trim()).map((s) => (
        <View key={s} style={styles.section}>
          <Heading>{t(`horoscope.section.${s}`)}</Heading>
          <SerifText size={16} style={styles.text}>
            {content[s]}
          </SerifText>
        </View>
      ))}

      {content.quarterHighlights && content.quarterHighlights.length > 0 && (
        <View style={styles.section}>
          <Heading>{t('horoscope.section.quarterHighlights')}</Heading>
          {content.quarterHighlights.map((q, i) => (
            <View key={QUARTERS[i] ?? String(i)} style={styles.item}>
              <AppText weight="bold" color="ink">
                {QUARTERS[i] ? t(QUARTERS[i]) : String(i + 1)}
              </AppText>
              <SerifText size={16} style={styles.text}>
                {q}
              </SerifText>
            </View>
          ))}
        </View>
      )}

      {content.keyDates && content.keyDates.length > 0 && (
        <View style={styles.section}>
          <Heading>{t('horoscope.section.keyDates')}</Heading>
          {content.keyDates.map((k) => (
            <View key={`${k.date}-${k.note}`} style={styles.keyDate}>
              <AppText weight="bold" color="goldDeep" style={styles.keyDateWhen}>
                {formatShortDate(k.date, i18n.language)}
              </AppText>
              <AppText color="ink" style={styles.flex}>
                {k.note}
              </AppText>
            </View>
          ))}
        </View>
      )}

      {content.remedy.trim() ? (
        <View style={styles.remedy}>
          <Heading>{t('horoscope.section.remedy')}</Heading>
          <SerifText size={16} style={styles.text}>
            {content.remedy}
          </SerifText>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  body: { gap: 20 },
  section: { gap: 6 },
  item: { gap: 2 },
  heading: { letterSpacing: 1, textTransform: 'uppercase' },
  text: { lineHeight: 27 },
  luckyRow: { flexDirection: 'row', gap: 10 },
  lucky: {
    flex: 1,
    gap: 2,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: colors.goldWash,
  },
  keyDate: { flexDirection: 'row', gap: 12 },
  keyDateWhen: { minWidth: 64 },
  remedy: {
    gap: 6,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.ivory,
  },
});
