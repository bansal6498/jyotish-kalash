import { Ionicons } from '@expo/vector-icons';
import { router, useCanGoBack, useFocusEffect } from 'expo-router';
import { setStatusBarStyle } from 'expo-status-bar';
import { useCallback, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, G } from 'react-native-svg';
import { AppText } from '@/components/AppText';
import { SerifText } from '@/features/home/ui';
import { colors } from '@/theme';

export interface HeaderTab<T extends string> {
  value: T;
  label: string;
}

/** Gold "PDF" pill for the header's action slot; shows a spinner while the PDF is made. */
export function PdfButton({ onPress, busy = false }: { onPress: () => void; busy?: boolean }) {
  const { t } = useTranslation();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={busy ? t('kundliPdf.preparing') : t('kundli.downloadPdf')}
      accessibilityState={{ busy, disabled: busy }}
      disabled={busy}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => [styles.pdf, pressed && styles.pressed]}
    >
      {busy ? (
        <ActivityIndicator size="small" color={colors.gold} style={styles.spinner} />
      ) : (
        <Ionicons name="download-outline" size={18} color={colors.gold} />
      )}
      <AppText size={13} weight="bold" color="gold">
        PDF
      </AppText>
    </Pressable>
  );
}

/**
 * Inner-page header of the Kundli section: back button, serif title, an optional action, the
 * person's profile strip and the section tabs. Draws under the status bar (Screen `edges={[]}`).
 */
export function KundliHeader<T extends string>({
  title,
  name,
  birthLine,
  right,
  tabs,
  value,
  onChange,
}: {
  title: string;
  name: string;
  birthLine?: string | undefined;
  right?: ReactNode;
  tabs: readonly HeaderTab<T>[];
  value: T;
  onChange: (value: T) => void;
}) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const canGoBack = useCanGoBack();
  const initial = Array.from(name.trim())[0]?.toUpperCase() ?? '';

  useFocusEffect(
    useCallback(() => {
      setStatusBarStyle('light');
      return () => setStatusBarStyle('dark');
    }, []),
  );

  return (
    <View style={[styles.header, { paddingTop: insets.top + 6 }]}>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Svg width={300} height={260} viewBox="0 0 300 260" style={styles.rings}>
          <G fill="none" stroke={colors.gold} strokeOpacity={0.14}>
            <Circle cx={238} cy={70} r={60} />
            <Circle cx={238} cy={70} r={92} />
          </G>
          <G fill={colors.ivory} fillOpacity={0.6}>
            <Circle cx={98} cy={22} r={1.2} />
            <Circle cx={168} cy={120} r={1} />
          </G>
        </Svg>
      </View>

      <View style={styles.titleRow}>
        {canGoBack && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.back')}
            onPress={() => router.back()}
            hitSlop={4}
            style={({ pressed }) => [styles.back, pressed && styles.pressed]}
          >
            <Ionicons name="chevron-back" size={20} color={colors.gold} />
          </Pressable>
        )}
        <SerifText
          size={25}
          color="ivory"
          numberOfLines={1}
          adjustsFontSizeToFit
          accessibilityRole="header"
          style={styles.flex}
        >
          {title}
        </SerifText>
        {right}
      </View>

      <View style={styles.profile} accessible>
        <View style={styles.avatar}>
          <SerifText size={17} color="gold">
            {initial}
          </SerifText>
        </View>
        <View style={styles.flex}>
          <AppText size={15} weight="bold" color="ivory" numberOfLines={1}>
            {name}
          </AppText>
          {birthLine !== undefined && (
            <AppText size={12.5} color="lavender" numberOfLines={1}>
              {birthLine}
            </AppText>
          )}
        </View>
      </View>

      {/* Wraps onto a second row so every tab is always in view. */}
      <View style={styles.tabs} accessibilityRole="tablist">
        {tabs.map((tab) => {
          const selected = tab.value === value;
          return (
            <Pressable
              key={tab.value}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              onPress={() => onChange(tab.value)}
              style={({ pressed }) => [
                styles.tab,
                selected && styles.tabSelected,
                pressed && !selected && styles.pressed,
              ]}
            >
              {/* One line: Android can measure Devanagari too narrow, wrap it and clip the rest. */}
              <AppText
                size={14}
                weight={selected ? 'bold' : 'medium'}
                color={selected ? 'ink' : 'ivory'}
                numberOfLines={1}
              >
                {tab.label}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** Radius of the header's rounded bottom; pass it as Screen `headerOverlap`. */
export const KUNDLI_HEADER_RADIUS = 34;

const styles = StyleSheet.create({
  header: {
    backgroundColor: colors.navy,
    paddingBottom: 20,
    borderBottomLeftRadius: KUNDLI_HEADER_RADIUS,
    borderBottomRightRadius: KUNDLI_HEADER_RADIUS,
    overflow: 'hidden',
  },
  rings: { position: 'absolute', top: 0, right: 0 },
  flex: { flex: 1, minWidth: 0 },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 20,
  },
  back: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: 'rgba(214,174,104,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.7 },
  spinner: { width: 18, height: 18 },
  pdf: {
    height: 40,
    paddingLeft: 10,
    paddingRight: 12,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(214,174,104,0.55)',
    backgroundColor: 'rgba(214,174,104,0.12)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  profile: {
    marginTop: 16,
    marginHorizontal: 20,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 18,
    backgroundColor: 'rgba(248,246,240,0.07)',
    borderWidth: 1,
    borderColor: 'rgba(248,246,240,0.12)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: colors.gold,
    backgroundColor: colors.nightRaised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabs: { marginTop: 14, flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 20 },
  tab: {
    minHeight: 38,
    paddingHorizontal: 16,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: 'rgba(248,246,240,0.28)',
    justifyContent: 'center',
  },
  tabSelected: { backgroundColor: colors.gold, borderColor: colors.gold },
});
