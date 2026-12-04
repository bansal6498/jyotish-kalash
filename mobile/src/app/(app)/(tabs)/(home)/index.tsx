import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { setStatusBarStyle } from 'expo-status-bar';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/AppText';
import { OfflineBanner } from '@/components/OfflineBanner';
import { useQueryClient } from '@tanstack/react-query';
import { ConsultSection } from '@/features/home/ConsultSection';
import { DiscoverSection } from '@/features/home/DiscoverSection';
import { HoroscopeSection } from '@/features/home/HoroscopeSection';
import { KundliWorldSection } from '@/features/home/KundliWorldSection';
import { NightSky } from '@/features/home/NightSky';
import { PanchangHeroCard } from '@/features/home/PanchangHeroCard';
import { SerifText } from '@/features/home/ui';
import { useMe } from '@/features/me/api';
import { formatLongDate } from '@/lib/dates';
import { colors, serifFamily } from '@/theme';

function greetingKey(hour: number) {
  if (hour < 12) return 'home.greetingMorning' as const;
  if (hour < 17) return 'home.greetingAfternoon' as const;
  return 'home.greetingEvening' as const;
}

function Greeting() {
  const { t, i18n } = useTranslation();
  const me = useMe();
  const firstName = me.data?.name?.split(' ')[0];
  const now = new Date();
  return (
    <View style={styles.header}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('home.openProfile')}
        onPress={() => router.navigate('/profile')}
        style={({ pressed }) => [styles.avatarRing, pressed && styles.pressed]}
      >
        <View style={styles.avatar}>
          {firstName ? (
            <AppText style={styles.initial}>{firstName.charAt(0).toUpperCase()}</AppText>
          ) : (
            <Ionicons name="person-outline" size={20} color={colors.gold} />
          )}
        </View>
      </Pressable>
      <View style={styles.flex}>
        <AppText variant="caption" color="lavenderMuted">
          {formatLongDate(now, i18n.language)}
        </AppText>
        <SerifText size={24} color="ivory" numberOfLines={1} accessibilityRole="header">
          {firstName
            ? t(greetingKey(now.getHours()), { name: firstName })
            : t('home.greetingNoName')}
        </SerifText>
      </View>
    </View>
  );
}

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);

  // The hero is navy, so light status-bar icons here and dark ones everywhere else.
  useFocusEffect(
    useCallback(() => {
      setStatusBarStyle('light');
      return () => setStatusBarStyle('dark');
    }, []),
  );

  const refresh = async () => {
    setRefreshing(true);
    try {
      await queryClient.refetchQueries({ type: 'active' });
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <View style={styles.screen}>
      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void refresh()}
            colors={[colors.goldDeep]}
            progressViewOffset={insets.top}
          />
        }
      >
        <View style={[styles.hero, { paddingTop: insets.top }]}>
          <NightSky />
          <OfflineBanner />
          <Greeting />
          <PanchangHeroCard />
        </View>
        <HoroscopeSection />
        <KundliWorldSection />
        <ConsultSection />
        <DiscoverSection />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.ivory },
  flex: { flex: 1, minWidth: 0 },
  content: { paddingBottom: 32 },
  hero: {
    backgroundColor: colors.night,
    borderBottomLeftRadius: 36,
    borderBottomRightRadius: 36,
    paddingBottom: 24,
    overflow: 'hidden',
  },
  header: {
    paddingTop: 14,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatarRing: {
    width: 48,
    height: 48,
    borderRadius: 24,
    padding: 2,
    backgroundColor: colors.gold,
    borderWidth: 1,
    borderColor: colors.violet,
  },
  avatar: {
    flex: 1,
    borderRadius: 22,
    backgroundColor: colors.nightRaised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initial: { fontFamily: serifFamily, fontSize: 19, lineHeight: 26, color: colors.gold },
  pressed: { opacity: 0.8 },
});
