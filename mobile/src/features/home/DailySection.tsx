import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { useLanguage } from '@/components/useLanguage';
import { WEEKDAYS, type Planet } from '@/features/astrology/types';
import { Compass, type Direction } from '@/features/home/Compass';
import { SectionHeader, SerifText } from '@/features/home/ui';
import { colors } from '@/theme';

// One room's Vastu tip a day, in turn; the compass points to that room's direction.
const VASTU_TOPICS: {
  key: 'home' | 'office' | 'kitchen' | 'bedroom' | 'entrance' | 'pooja';
  direction: Direction;
}[] = [
  { key: 'home', direction: 'ne' },
  { key: 'office', direction: 'e' },
  { key: 'kitchen', direction: 'se' },
  { key: 'bedroom', direction: 'sw' },
  { key: 'entrance', direction: 'n' },
  { key: 'pooja', direction: 'ne' },
];

// Each weekday is ruled by a graha; its beej mantra is recited that day.
const DAY_LORD: Record<(typeof WEEKDAYS)[number], Planet> = {
  sunday: 'sun',
  monday: 'moon',
  tuesday: 'mars',
  wednesday: 'mercury',
  thursday: 'jupiter',
  friday: 'venus',
  saturday: 'saturn',
};

/** Today's Vastu tip and the mantra of the day's ruling graha, in one card. */
export function DailySection() {
  const { t } = useTranslation();
  const language = useLanguage();
  const today = new Date();
  const topic = VASTU_TOPICS[today.getDate() % VASTU_TOPICS.length] ?? VASTU_TOPICS[0];
  const day = WEEKDAYS[today.getDay()] ?? 'sunday';
  const lord = DAY_LORD[day];

  return (
    <View style={styles.section}>
      <SectionHeader title={t('home.dailyTitle')} />
      <View style={styles.card}>
        {topic && (
          <View style={styles.row} accessible>
            <Compass direction={topic.direction} size={44} />
            <View style={styles.flex}>
              <AppText weight="bold" style={styles.eyebrowTeal}>
                {t('home.vastu.tipFor', { topic: t(`home.vastu.topic.${topic.key}`) })}
              </AppText>
              <AppText color="ink" numberOfLines={3} style={styles.tip}>
                {t(`home.vastu.tip.${topic.key}`)}
              </AppText>
            </View>
          </View>
        )}
        <View style={styles.divider} />
        <View style={styles.row} accessible>
          <View style={styles.lord} accessibilityLabel={t(`astro.planet.${lord}`)}>
            <SerifText size={language === 'hi' ? 18 : 16} color="gold">
              {t(`astro.planetShort.${lord}`)}
            </SerifText>
          </View>
          <View style={styles.flex}>
            <AppText weight="bold" color="goldDeep" style={styles.eyebrow}>
              {t('home.dayMantra', { day: t(`astro.weekday.${day}`) })}
            </AppText>
            <SerifText size={18}>{t(`home.mantra.${day}`)}</SerifText>
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: 22, marginHorizontal: 20 },
  card: {
    marginTop: 10,
    borderRadius: 20,
    paddingVertical: 12,
    paddingHorizontal: 14,
    backgroundColor: colors.goldWash,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flex: { flex: 1, minWidth: 0 },
  eyebrowTeal: { fontSize: 11.5, letterSpacing: 0.6, color: '#2E7D6B' },
  eyebrow: { fontSize: 11.5, letterSpacing: 0.6 },
  tip: { marginTop: 1, fontSize: 13, lineHeight: 19 },
  divider: { height: 1, marginVertical: 10, backgroundColor: 'rgba(122,90,34,0.15)' },
  lord: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.night,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
