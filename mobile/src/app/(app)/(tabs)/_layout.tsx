import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import type { ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { useLanguage } from '@/components/useLanguage';
import { colors, fontFamily } from '@/theme';

type IconName = ComponentProps<typeof Ionicons>['name'];

const TABS: {
  name: string;
  title: 'nav.home' | 'nav.kundli' | 'nav.consult' | 'nav.shop' | 'nav.profile';
  icon: IconName;
}[] = [
  { name: 'index', title: 'nav.home', icon: 'home-outline' },
  { name: 'kundli', title: 'nav.kundli', icon: 'planet-outline' },
  { name: 'consult', title: 'nav.consult', icon: 'videocam-outline' },
  { name: 'shop', title: 'nav.shop', icon: 'bag-handle-outline' },
  { name: 'profile', title: 'nav.profile', icon: 'person-circle-outline' },
];

export default function TabsLayout() {
  const { t } = useTranslation();
  const language = useLanguage();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border },
        tabBarLabelStyle: { fontFamily: fontFamily(language, 'medium'), fontSize: 12 },
      }}
    >
      {TABS.map((tab) => (
        <Tabs.Screen
          key={tab.name}
          name={tab.name}
          options={{
            title: t(tab.title),
            tabBarIcon: ({ color, size }) => (
              <Ionicons
                name={tab.icon}
                size={size}
                color={typeof color === 'string' ? color : colors.textMuted}
              />
            ),
          }}
        />
      ))}
    </Tabs>
  );
}
