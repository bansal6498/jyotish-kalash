import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState, type ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, G, Path, Text as SvgText } from 'react-native-svg';
import { AppText } from '@/components/AppText';
import { useLanguage } from '@/components/useLanguage';
import { Gradient, SectionTitle } from '@/features/home/ui';
import { colors, fontFamily } from '@/theme';

const TEAL = '#7FD1B9';

type Direction = 'n' | 'ne' | 'e' | 'se' | 'sw';
/** Clockwise from north, in degrees. */
const ANGLE: Record<Direction, number> = { n: 0, ne: 45, e: 90, se: 135, sw: 225 };

const TOPICS: {
  key: 'home' | 'office' | 'kitchen' | 'bedroom' | 'entrance' | 'pooja';
  icon: ComponentProps<typeof Ionicons>['name'];
  direction: Direction;
}[] = [
  { key: 'home', icon: 'home-outline', direction: 'ne' },
  { key: 'office', icon: 'briefcase-outline', direction: 'e' },
  { key: 'kitchen', icon: 'restaurant-outline', direction: 'se' },
  { key: 'bedroom', icon: 'bed-outline', direction: 'sw' },
  { key: 'entrance', icon: 'enter-outline', direction: 'n' },
  { key: 'pooja', icon: 'flame-outline', direction: 'ne' },
];
type Topic = (typeof TOPICS)[number];
const HOME_TOPIC: Topic = { key: 'home', icon: 'home-outline', direction: 'ne' };

/** Compass with the needle on the direction the tip is about. */
function Compass({ direction }: { direction: Direction }) {
  const { t } = useTranslation();
  const language = useLanguage();
  const font = fontFamily(language, 'bold');
  const angle = ANGLE[direction];
  const rad = (angle * Math.PI) / 180;
  const label = { x: 46 + 38 * Math.sin(rad), y: 46 - 38 * Math.cos(rad) + 3 };
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={t('home.vastu.compassA11y', {
        direction: t(`home.vastu.dir.${direction}`),
      })}
    >
      <Svg width={92} height={92} viewBox="0 0 92 92">
        <Circle cx={46} cy={46} r={43} fill={colors.night} stroke={TEAL} strokeOpacity={0.5} />
        <Circle
          cx={46}
          cy={46}
          r={31}
          fill="none"
          stroke={colors.gold}
          strokeOpacity={0.35}
          strokeDasharray="2 4"
        />
        <Path d="M46 10v6M46 76v6M10 46h6M76 46h6" stroke={colors.gold} strokeOpacity={0.6} />
        {/* Needle drawn pointing north-east, turned to the tip's direction. */}
        <G transform={`rotate(${angle - 45} 46 46)`}>
          <Path d="M46 46 66 26 50 42z" fill={colors.gold} />
          <Path d="M46 46 26 66 42 50z" fill={colors.ivory} fillOpacity={0.35} />
        </G>
        <Circle cx={46} cy={46} r={3.5} fill={colors.gold} />
        <G fontFamily={font} fontSize={10} fill={colors.ivory} textAnchor="middle">
          <SvgText x={46} y={25}>
            {t('home.vastu.cardinal.n')}
          </SvgText>
          <SvgText x={46} y={75}>
            {t('home.vastu.cardinal.s')}
          </SvgText>
          <SvgText x={23} y={50}>
            {t('home.vastu.cardinal.w')}
          </SvgText>
          <SvgText x={70} y={50}>
            {t('home.vastu.cardinal.e')}
          </SvgText>
        </G>
        <SvgText
          x={label.x}
          y={label.y}
          fontFamily={font}
          fontSize={8.5}
          fill={TEAL}
          textAnchor="middle"
        >
          {t(`home.vastu.dir.${direction}`)}
        </SvgText>
      </Svg>
    </View>
  );
}

function TopicChip({
  topic,
  selected,
  onPress,
}: {
  topic: Topic;
  selected: boolean;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [styles.chip, selected && styles.chipOn, pressed && styles.pressed]}
    >
      <Ionicons name={topic.icon} size={15} color={selected ? colors.night : TEAL} />
      <AppText
        variant="caption"
        weight={selected ? 'bold' : 'regular'}
        color={selected ? 'night' : 'ivory'}
      >
        {t(`home.vastu.topic.${topic.key}`)}
      </AppText>
    </Pressable>
  );
}

/** Vastu tip of the day (or of the room the user picks) and a link to book a Vastu consultation. */
export function VastuSection() {
  const { t } = useTranslation();
  const [picked, setPicked] = useState<Topic['key']>();
  // One room a day, in turn, until the user picks one.
  const todayIndex = new Date().getDate() % TOPICS.length;
  const topic = TOPICS.find((tp) => tp.key === picked) ?? TOPICS[todayIndex] ?? HOME_TOPIC;

  return (
    <View style={styles.section}>
      <SectionTitle>{t('home.vastu.title')}</SectionTitle>
      <AppText variant="caption" color="inkMuted" style={styles.subtitle}>
        {t('home.vastu.subtitle')}
      </AppText>

      <View style={styles.card}>
        <Gradient colors={['#1D3A44', colors.nightBar, colors.nightBar]} angle={150} />
        <View style={styles.tipRow}>
          <Compass direction={topic.direction} />
          <View style={styles.flex}>
            <AppText variant="caption" weight="bold" style={styles.eyebrow}>
              {picked
                ? t('home.vastu.tipFor', { topic: t(`home.vastu.topic.${topic.key}`) })
                : t('home.vastu.tipToday')}
            </AppText>
            <AppText style={styles.tip}>{t(`home.vastu.tip.${topic.key}`)}</AppText>
          </View>
        </View>
        <View style={styles.chips} accessibilityRole="tablist">
          {TOPICS.map((tp) => (
            <TopicChip
              key={tp.key}
              topic={tp}
              selected={tp.key === topic.key}
              onPress={() => setPicked(tp.key)}
            />
          ))}
        </View>
      </View>

      <View style={styles.expert}>
        <View style={styles.avatar}>
          <Gradient colors={['#2E7D6B', '#1D3A44']} angle={140} />
          <Svg width={36} height={40} viewBox="0 0 40 44" fill={colors.ivory} fillOpacity={0.85}>
            <Circle cx={20} cy={14} r={9} />
            <Path d="M2 44c1-11 8-17 18-17s17 6 18 17z" />
          </Svg>
        </View>
        <View style={styles.flex}>
          <AppText weight="bold" color="ivory" style={styles.expertTitle}>
            {t('home.vastu.expertTitle')}
          </AppText>
          <AppText variant="caption" color="lavenderMuted" style={styles.expertBody}>
            {t('home.vastu.expertBody')}
          </AppText>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${t('home.vastu.book')}: ${t('home.vastu.expertTitle')}`}
          onPress={() => router.navigate('/consult')}
          style={({ pressed }) => [styles.book, pressed && styles.pressed]}
        >
          <AppText variant="caption" weight="bold" color="night" style={styles.bookText}>
            {t('home.vastu.book')}
          </AppText>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: 28, marginHorizontal: 20 },
  subtitle: { paddingTop: 2 },
  flex: { flex: 1, minWidth: 0 },
  card: {
    marginTop: 12,
    borderRadius: 24,
    padding: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(127,209,185,0.3)',
  },
  tipRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  eyebrow: { fontSize: 11.5, letterSpacing: 1, color: TEAL },
  tip: { marginTop: 4, fontSize: 14, lineHeight: 22, color: '#E6E3F2' },
  chips: { marginTop: 14, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: 18,
    backgroundColor: 'rgba(248,246,240,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(127,209,185,0.28)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  chipOn: { backgroundColor: TEAL, borderColor: TEAL },
  expert: {
    marginTop: 12,
    borderRadius: 20,
    paddingVertical: 12,
    paddingHorizontal: 14,
    backgroundColor: colors.nightBar,
    borderWidth: 1,
    borderColor: 'rgba(214,174,104,0.28)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  expertTitle: { fontSize: 15 },
  expertBody: { fontSize: 12 },
  book: {
    height: 40,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bookText: { fontSize: 13.5 },
  pressed: { opacity: 0.8 },
});
