import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps, ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import type { Verdict } from '@/features/astrology/types';
import { SerifText } from '@/features/home/ui';
import { colors, statusTones, type StatusTone } from '@/theme';

/** Status tag colours for each verdict. */
export const verdictTone: Record<Verdict, StatusTone> = {
  excellent: 'exalted',
  good: 'exalted',
  average: 'own',
  notRecommended: 'enemy',
};

/** Score ring colour for a verdict, on a light card or on navy. */
export function verdictColor(verdict: Verdict, onDark = false): string {
  if (onDark) {
    return verdict === 'notRecommended'
      ? '#F2B6A8'
      : verdict === 'average'
        ? colors.gold
        : '#8FD3B6';
  }
  return statusTones[verdictTone[verdict]].fg;
}

/** Points bar / text colour for one koota: full, partial or none. */
export function kootaColor(obtained: number, max: number): string {
  if (obtained <= 0) return statusTones.enemy.fg;
  if (obtained >= max) return statusTones.exalted.fg;
  return colors.goldText;
}

export function Tag({
  tone,
  text,
  center = false,
}: {
  tone: StatusTone;
  text: string;
  /** Centre the tag in its column instead of pinning it to the start. */
  center?: boolean;
}) {
  const { bg, fg } = statusTones[tone];
  return (
    <View style={[styles.tag, center && styles.tagCenter, { backgroundColor: bg }]}>
      <AppText size={12} weight="bold" style={{ color: fg }} numberOfLines={1}>
        {text}
      </AppText>
    </View>
  );
}

/** Round initial with a gold ring. */
export function Initial({
  name,
  size = 44,
  dark = true,
}: {
  name: string;
  size?: number;
  dark?: boolean;
}) {
  const initial = Array.from(name.trim())[0]?.toUpperCase() ?? '';
  return (
    <View
      style={[
        styles.initial,
        { width: size, height: size, borderRadius: size / 2 },
        dark ? styles.initialDark : styles.initialLight,
      ]}
    >
      <SerifText size={Math.round(size * 0.42)} color={dark ? 'gold' : 'goldDeep'}>
        {initial}
      </SerifText>
    </View>
  );
}

/** White rounded card with an icon badge and a serif title. */
export function InfoCard({
  icon,
  iconColor = colors.goldDeep,
  title,
  right,
  children,
}: {
  icon: ComponentProps<typeof Ionicons>['name'];
  iconColor?: string;
  title: string;
  right?: ReactNode;
  children: ReactNode;
}) {
  return (
    <View style={styles.card}>
      <View style={styles.cardHead}>
        <View style={styles.cardIcon}>
          <Ionicons name={icon} size={18} color={iconColor} />
        </View>
        <SerifText size={20} accessibilityRole="header" style={styles.flex}>
          {title}
        </SerifText>
        {right}
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  // One line and no shrinking: Android can measure Devanagari too narrow, wrap it and clip the rest.
  tag: {
    flexShrink: 0,
    minHeight: 22,
    paddingHorizontal: 10,
    borderRadius: 11,
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  tagCenter: { alignSelf: 'center' },
  initial: { alignItems: 'center', justifyContent: 'center', borderWidth: 1.5 },
  initialDark: { borderColor: colors.gold, backgroundColor: colors.nightRaised },
  initialLight: { borderColor: colors.gold, backgroundColor: colors.goldWash },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    padding: 16,
    gap: 12,
  },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cardIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.goldWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
