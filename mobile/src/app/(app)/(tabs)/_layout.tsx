import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import type { ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLanguage } from '@/components/useLanguage';
import { colors, fontFamily } from '@/theme';

type IconName = ComponentProps<typeof Ionicons>['name'];

const TABS: {
  name: string;
  title: 'nav.home' | 'nav.kundli' | 'nav.matching' | 'nav.consult' | 'nav.shop' | 'nav.profile';
  icon: IconName;
}[] = [
  { name: '(home)', title: 'nav.home', icon: 'home-outline' },
  { name: 'kundli', title: 'nav.kundli', icon: 'planet-outline' },
  { name: 'matching', title: 'nav.matching', icon: 'heart-outline' },
  { name: 'consult', title: 'nav.consult', icon: 'videocam-outline' },
  { name: 'shop', title: 'nav.shop', icon: 'bag-handle-outline' },
  { name: '(profile)', title: 'nav.profile', icon: 'person-circle-outline' },
];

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
            // Six tabs: let a long label ("Kundli Matching") wrap to two lines instead of cutting it.
            tabBarLabel: ({ color, focused }) => (
              <Text
                numberOfLines={2}
                style={{
                  color,
                  fontFamily: fontFamily(language, focused ? 'bold' : 'medium'),
                  fontSize: 11,
                  lineHeight: language === 'hi' ? 16 : 13, // Devanagari needs taller lines
                  textAlign: 'center',
                }}
              >
                {
                  // Android measures Devanagari too narrow and clips its own wrap, so break it here.
                  language === 'hi' ? t(tab.title).replace(' ', '\n') : t(tab.title)
                }
              </Text>
            ),
            tabBarIcon: ({ color, focused }) => (
              <View style={[styles.iconPill, focused && styles.iconPillActive]}>
                <Ionicons
                  name={tab.icon}
                  size={20}
                  color={typeof color === 'string' ? color : colors.lavenderMuted}
                />
              </View>
            ),
          }}
        />
      ))}
    </Tabs>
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
