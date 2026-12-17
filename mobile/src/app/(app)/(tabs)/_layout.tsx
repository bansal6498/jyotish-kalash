import { Ionicons } from '@expo/vector-icons';
import { Tabs, useSegments } from 'expo-router';
import type { ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLanguage } from '@/components/useLanguage';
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

const TAB_BAR_HEIGHT = 66;

export default function TabsLayout() {
  const { t } = useTranslation();
  const language = useLanguage();
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.gold,
        tabBarInactiveTintColor: colors.lavenderMuted,
        tabBarStyle: {
          backgroundColor: colors.nightBar,
          borderTopColor: 'rgba(214,174,104,0.22)',
          // Room for a two-line label (default is 49 + inset).
          height: TAB_BAR_HEIGHT + insets.bottom,
        },
      }}
    >
      {TABS.map((tab) => (
        <Tabs.Screen
          key={tab.name}
          name={tab.name}
          options={{
            title: t(tab.title),
            // Let a long label (e.g. Hindi) wrap to two lines instead of cutting it.
            tabBarLabel: () => (
              <TabLabel name={tab.name} title={t(tab.title)} language={language} />
            ),
            tabBarIcon: () => <TabIcon name={tab.name} icon={tab.icon} />,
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
  );
}

function TabLabel({
  name,
  title,
  language,
}: {
  name: string;
  title: string;
  language: 'en' | 'hi';
}) {
  const focused = useActiveTab() === name;
  return (
    <Text
      numberOfLines={2}
      style={{
        color: focused ? colors.gold : colors.lavenderMuted,
        fontFamily: fontFamily(language, focused ? 'bold' : 'medium'),
        fontSize: 11,
        lineHeight: language === 'hi' ? 16 : 13, // Devanagari needs taller lines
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

function TabIcon({ name, icon }: { name: string; icon: IconName }) {
  const focused = useActiveTab() === name;
  return (
    <View style={[styles.iconPill, focused && styles.iconPillActive]}>
      <Ionicons name={icon} size={20} color={focused ? colors.gold : colors.lavenderMuted} />
    </View>
  );
}

const styles = StyleSheet.create({
  iconPill: {
    width: 44,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconPillActive: { backgroundColor: 'rgba(214,174,104,0.16)' },
});
