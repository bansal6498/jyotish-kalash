import { Ionicons } from '@expo/vector-icons';
import { router, type Href } from 'expo-router';
import type { ComponentProps, ReactNode } from 'react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { AppText } from '@/components/AppText';
import { SectionHeader } from '@/features/home/ui';
import { useComingSoon } from '@/stores/comingSoon';
import { colors } from '@/theme';

const COLUMNS = 4;
const CIRCLE = 58;

const ICON = {
  stroke: colors.gold,
  strokeWidth: 1.6,
  fill: 'none',
  strokeLinejoin: 'round',
} as const;

function KundliIcon() {
  return (
    <Svg width={26} height={26} viewBox="0 0 48 48" {...ICON} strokeWidth={2.4}>
      <Rect x={5} y={5} width={38} height={38} rx={3} />
      <Path d="M5 5 43 43M43 5 5 43M24 5 43 24 24 43 5 24z" />
    </Svg>
  );
}

function MatchIcon() {
  return (
    <Svg width={30} height={24} viewBox="0 0 54 40" {...ICON} strokeWidth={2.4}>
      <Path d="M17 6 31 20 17 34 3 20z" />
      <Path d="M37 6 51 20 37 34 23 20z" stroke="#E59AB5" />
    </Svg>
  );
}

type IconName = ComponentProps<typeof Ionicons>['name'];

interface Item {
  key: string;
  icon: ReactNode;
  label: string;
  /** Opens this screen. Items without one are "Coming soon" and open the notify sheet. */
  href?: Href;
  badge?: string;
}

// Tiles that are not built yet. They show a "Soon" tag and open the "We're building this" sheet.
const SOON = [
  { key: 'festivals', icon: 'flame-outline' },
  { key: 'vivahMuhurat', icon: 'heart-outline' },
  { key: 'vastuTips', icon: 'home-outline' },
  { key: 'zodiacSigns', icon: 'planet-outline' },
  { key: 'gemstone', icon: 'diamond-outline' },
  { key: 'numerology', icon: 'calculator-outline' },
  { key: 'babyNames', icon: 'happy-outline' },
  { key: 'tarot', icon: 'albums-outline' },
  { key: 'mantras', icon: 'musical-notes-outline' },
  { key: 'katha', icon: 'book-outline' },
] as const satisfies readonly { key: string; icon: IconName }[];

function useItems(): Item[] {
  const { t } = useTranslation();
  return [
    { key: 'kundli', icon: <KundliIcon />, label: t('nav.kundli'), href: '/kundli' },
    {
      key: 'matching',
      icon: <MatchIcon />,
      label: t('home.toolMatching'),
      href: '/matching',
      badge: '36',
    },
    {
      key: 'horoscope',
      icon: <Ionicons name="sparkles-outline" size={24} color={colors.gold} />,
      label: t('home.toolHoroscope'),
      href: '/horoscope',
    },
    {
      key: 'panchang',
      icon: <Ionicons name="calendar-outline" size={24} color={colors.gold} />,
      label: t('panchang.title'),
      href: '/panchang',
    },
    ...SOON.map(({ key, icon }) => ({
      key,
      icon: <Ionicons name={icon} size={24} color={colors.gold} />,
      label: t(`home.soonTools.${key}`),
    })),
  ];
}

function Tool({ item, style }: { item: Item; style: object }) {
  const { t } = useTranslation();
  const soon = item.href === undefined;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={soon ? `${item.label}, ${t('common.comingSoon')}` : item.label}
      onPress={() =>
        item.href ? router.navigate(item.href) : useComingSoon.getState().show(item.key, item.label)
      }
      style={({ pressed }) => [styles.tool, style, pressed && styles.pressed]}
    >
      <View style={[styles.circle, soon && styles.circleSoon]}>
        {item.icon}
        {item.badge !== undefined && (
          <View style={styles.badge}>
            <AppText weight="bold" color="night" style={styles.badgeText}>
              {item.badge}
            </AppText>
          </View>
        )}
        {soon && (
          <View style={styles.soonTag}>
            <AppText weight="bold" color="goldDeep" style={styles.soonText}>
              {t('home.soon')}
            </AppText>
          </View>
        )}
      </View>
      <AppText weight="medium" color="ink" numberOfLines={2} style={styles.label}>
        {item.label}
      </AppText>
    </Pressable>
  );
}

/** Free astrology tools that bring people back to the app, plus the "Coming soon" tiles. */
export function ToolsSection() {
  const { t } = useTranslation();
  const items = useItems();
  const [width, setWidth] = useState(0);
  // Four columns whose outer circles sit on the section's edges (like the cards above and below),
  // not inset by the empty space around each circle inside its column.
  const column = width > 0 ? (width - CIRCLE) / (COLUMNS - 1) : 0;
  const bleed = width > 0 ? (column - CIRCLE) / 2 : 0;
  return (
    <View
      style={styles.section}
      onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
    >
      <SectionHeader title={t('home.toolsTitle')} />
      <View style={[styles.grid, { marginHorizontal: -bleed }]}>
        {items.map((item) => (
          <Tool
            key={item.key}
            item={item}
            style={column > 0 ? { width: column } : styles.gridTool}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: 22, marginHorizontal: 20 },
  grid: { marginTop: 10, flexDirection: 'row', flexWrap: 'wrap', rowGap: 14 },
  gridTool: { width: '25%' },
  tool: { minWidth: 0, alignItems: 'center', gap: 6 },
  circle: {
    width: CIRCLE,
    height: CIRCLE,
    borderRadius: CIRCLE / 2,
    backgroundColor: colors.night,
    borderWidth: 1.5,
    borderColor: 'rgba(214,174,104,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 6px 14px rgba(16,21,43,0.18)',
  },
  circleSoon: { opacity: 0.8 },
  badge: {
    position: 'absolute',
    top: -4,
    right: -6,
    minWidth: 24,
    height: 20,
    paddingHorizontal: 4,
    borderRadius: 10,
    backgroundColor: colors.gold,
    borderWidth: 2,
    borderColor: colors.ivory,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { fontSize: 10.5, lineHeight: 14 },
  soonTag: {
    position: 'absolute',
    bottom: -6,
    paddingHorizontal: 6,
    borderRadius: 8,
    backgroundColor: colors.goldWash,
    borderWidth: 1,
    borderColor: colors.ivory,
  },
  soonText: { fontSize: 9.5, lineHeight: 15 },
  label: { fontSize: 12.5, lineHeight: 16, textAlign: 'center' },
  pressed: { opacity: 0.75 },
});
