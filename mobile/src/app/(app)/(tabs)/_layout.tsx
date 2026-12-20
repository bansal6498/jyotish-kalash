import { Ionicons } from '@expo/vector-icons';
import { Tabs, useSegments } from 'expo-router';
import type { ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ComingSoonSheet } from '@/features/home/ComingSoonSheet';
import { Gradient, HERO_GRADIENT } from '@/features/home/ui';
import { useLanguage } from '@/components/useLanguage';
import { useNavTrail } from '@/lib/navHistory';
import { colors, fontFamily } from '@/theme';

type IconName = ComponentProps<typeof Ionicons>['name'];

const TABS: {
  name: string;
  title: 'nav.home' | 'nav.kundli' | 'nav.consult' | 'nav.shop';
  icon: IconName;
}[] = [
  { name: '(home)', title: 'nav.home', icon: 'home-outline' },
  { name: 'kundli', title: 'nav.kundli', icon: 'planet-outline' },
  { name: 'consult', title: 'nav.consult', icon: 'videocam-outline' },
  { name: 'shop', title: 'nav.shop', icon: 'bag-handle-outline' },
];

// Real tabs (so pushing to them works) with their footer button hidden.
const HIDDEN_TABS = ['matching', '(profile)'];

// Hidden routes light up the footer tab they belong to (Matching is opened from Kundli, Profile from Home).
const PARENT_TAB: Record<string, string> = { matching: 'kundli', '(profile)': '(home)' };

/** Footer tab to highlight for the current route, so Matching and Profile keep their old mapping. */
function useActiveTab(): string | undefined {
  const segments: string[] = useSegments();
  const current = segments[2];
  return current ? (PARENT_TAB[current] ?? current) : undefined;
}

// Docked footer: the Home header's shape flipped (full width, rounded top corners) with a gold-lit active tab.
const TAB_BAR_CONTENT = 78;
// Short screens (iPhone SE: 667pt) get a slimmer dock: the full one costs ~12% of their height.
const COMPACT_BELOW = 700;
const TAB_BAR_CONTENT_COMPACT = 62;
// Android: icon + tall (Devanagari) label overflow the iOS content height and run into the gesture handle
// drawn in the bottom inset, so give the dock a few extra points of content height there.
const ANDROID_EXTRA = Platform.OS === 'android' ? 8 : 0;
const DOCK_RADIUS = 32;
const GLOW = colors.gold; // app gold, lights the active tab
const GLOW_INK = colors.night; // navy icon on the lit circle

export default function TabsLayout() {
  useNavTrail();
  const { t } = useTranslation();
  const language = useLanguage();
  const insets = useSafeAreaInsets();
  const compact = useWindowDimensions().height < COMPACT_BELOW;
  const pill = compact ? 30 : 36;
  return (
    <>
      <Tabs
        screenListeners={({ navigation, route }) => ({
          // The tab bar re-applies the params Profile/Home left on the tab (screen: 'orders'), which
          // reopens that screen. Clear its stack and open the first screen ourselves instead.
          tabPress: (e) => {
            if (navigation.isFocused()) return;
            e.preventDefault();
            const stackKey = navigation
              .getState()
              .routes.find((r: { key: string }) => r.key === route.key)?.state?.key;
            if (stackKey) navigation.dispatch({ type: 'POP_TO_TOP', target: stackKey });
            navigation.navigate(route.name, { screen: 'index' });
          },
        })}
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: GLOW,
          tabBarInactiveTintColor: colors.lavenderMuted,
          tabBarBackground: () => <DockBackground />,
          // Size the icon slot to the 36pt circle (the default slot is smaller, so the circle overflowed it) and set the circle-to-name gap.
          tabBarIconStyle: { width: pill, height: pill, marginBottom: compact ? 3 : 8 },
          tabBarStyle: {
            position: 'relative',
            backgroundColor: 'transparent',
            borderTopWidth: 0,
            // Content height plus the safe-area inset so the bar runs under the home indicator.
            height:
              (compact ? TAB_BAR_CONTENT_COMPACT : TAB_BAR_CONTENT) + ANDROID_EXTRA + insets.bottom,
            paddingBottom: insets.bottom, // the item's own 5pt = 5pt below the label; the inset covers the home indicator
            paddingTop: 7, // plus the tab item's own 5pt = 12pt above the circle
            borderTopLeftRadius: DOCK_RADIUS,
            borderTopRightRadius: DOCK_RADIUS,
            shadowColor: '#000',
            shadowOpacity: 0.3,
            shadowRadius: 14,
            shadowOffset: { width: 0, height: -4 },
            elevation: 12,
          },
        }}
      >
        {TABS.map((tab) => (
          <Tabs.Screen
            key={tab.name}
            name={tab.name}
            options={{
              title: t(tab.title),
              // Explicit label so VoiceOver reads just the name, not the composed icon + label text.
              tabBarAccessibilityLabel: t(tab.title),
              // Let a long label (e.g. Hindi) wrap to two lines instead of cutting it.
              tabBarLabel: () => (
                <TabLabel
                  name={tab.name}
                  title={t(tab.title)}
                  language={language}
                  compact={compact}
                />
              ),
              tabBarIcon: () => <TabIcon name={tab.name} icon={tab.icon} size={pill} />,
            }}
          />
        ))}
        {HIDDEN_TABS.map((name) => (
          <Tabs.Screen
            key={name}
            name={name}
            options={{ tabBarButton: () => null, tabBarItemStyle: { display: 'none' } }}
          />
        ))}
      </Tabs>
      <ComingSoonSheet />
    </>
  );
}

// Straight top-to-bottom (no diagonal, so no light corner) and a deeper indigo than the header's start.
const DOCK_GRADIENT = [colors.night, HERO_GRADIENT[1], '#22235A'] as const;

/** Rounded-top dock in the headers' navy-to-indigo gradient, mirrored so the indigo sits at the screen edge. */
function DockBackground() {
  return (
    <View style={styles.dock} pointerEvents="none">
      <Gradient colors={DOCK_GRADIENT} angle={180} />
    </View>
  );
}

function TabLabel({
  name,
  title,
  language,
  compact,
}: {
  name: string;
  title: string;
  language: 'en' | 'hi';
  compact: boolean;
}) {
  const focused = useActiveTab() === name;
  return (
    <Text
      numberOfLines={2}
      style={{
        color: focused ? GLOW : colors.lavenderMuted,
        fontFamily: fontFamily(language, focused ? 'bold' : 'medium'),
        fontSize: compact ? 13 : 15,
        lineHeight: language === 'hi' ? (compact ? 19 : 22) : compact ? 16 : 18, // Devanagari needs taller lines
        textAlign: 'center',
      }}
    >
      {
        // Android measures Devanagari too narrow and clips its own wrap, so break it here.
        language === 'hi' ? title.replace(' ', '\n') : title
      }
    </Text>
  );
}

function TabIcon({ name, icon, size }: { name: string; icon: IconName; size: number }) {
  const focused = useActiveTab() === name;
  return (
    <View style={{ width: size, height: size }} collapsable={false}>
      {/* Android: toggling a view's background/radius in place renders the lit circle as a square after a tab
          switch, so the circle is its own view that mounts only while the tab is active (iOS glow via shadow). */}
      {focused && (
        <View
          style={[StyleSheet.absoluteFill, styles.iconPillActive, { borderRadius: size / 2 }]}
        />
      )}
      <View style={[styles.iconPill, { width: size, height: size, borderRadius: size / 2 }]}>
        <Ionicons
          name={icon}
          size={size < 36 ? 18 : 20}
          color={focused ? GLOW_INK : colors.lavenderMuted}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  dock: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderTopLeftRadius: DOCK_RADIUS,
    borderTopRightRadius: DOCK_RADIUS,
    backgroundColor: colors.night,
    overflow: 'hidden',
  },
  iconPill: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconPillActive: {
    backgroundColor: GLOW,
    shadowColor: GLOW,
    shadowOpacity: 0.55,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 0 },
    // No `elevation` here: on Android it draws a square shadow/glow behind the round circle (iOS-only glow).
  },
});
