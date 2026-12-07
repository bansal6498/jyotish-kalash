import { Ionicons } from '@expo/vector-icons';
import { router, type Href } from 'expo-router';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { AppText } from '@/components/AppText';
import { SectionHeader } from '@/features/home/ui';
import { colors } from '@/theme';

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

function Tool({
  icon,
  label,
  href,
  badge,
}: {
  icon: ReactNode;
  label: string;
  href: Href;
  badge?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => router.navigate(href)}
      style={({ pressed }) => [styles.tool, pressed && styles.pressed]}
    >
      <View style={styles.circle}>
        {icon}
        {badge !== undefined && (
          <View style={styles.badge}>
            <AppText weight="bold" color="night" style={styles.badgeText}>
              {badge}
            </AppText>
          </View>
        )}
      </View>
      <AppText weight="medium" color="ink" numberOfLines={1} style={styles.label}>
        {label}
      </AppText>
    </Pressable>
  );
}

/** Free astrology tools that bring people back to the app. */
export function ToolsSection() {
  const { t } = useTranslation();
  return (
    <View style={styles.section}>
      <SectionHeader title={t('home.toolsTitle')} />
      <View style={styles.row}>
        <Tool icon={<KundliIcon />} label={t('nav.kundli')} href="/kundli" />
        <Tool icon={<MatchIcon />} label={t('home.toolMatching')} href="/matching" badge="36" />
        <Tool
          icon={<Ionicons name="sparkles-outline" size={24} color={colors.gold} />}
          label={t('home.toolHoroscope')}
          href="/horoscope"
        />
        <Tool
          icon={<Ionicons name="calendar-outline" size={24} color={colors.gold} />}
          label={t('panchang.title')}
          href="/panchang"
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: 22, marginHorizontal: 20 },
  row: { marginTop: 10, flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  tool: { flex: 1, minWidth: 0, alignItems: 'center', gap: 6 },
  circle: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: colors.night,
    borderWidth: 1.5,
    borderColor: 'rgba(214,174,104,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 6px 14px rgba(16,21,43,0.18)',
  },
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
  label: { fontSize: 12.5 },
  pressed: { opacity: 0.75 },
});
