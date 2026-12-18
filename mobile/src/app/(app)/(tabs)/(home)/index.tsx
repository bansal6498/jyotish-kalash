import { useQueryClient } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { setStatusBarStyle } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Animated, RefreshControl, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/AppText';
import { HERO_GRADIENT, SerifText } from '@/features/home/ui';
import { ProfileAvatar } from '@/features/home/ProfileAvatar';
import { NotificationBell } from '@/features/notifications/ui';
import { BookingSection } from '@/features/home/BookingSection';
import { ComingSoonSheet } from '@/features/home/ComingSoonSheet';
import { DoshaCta } from '@/features/home/DoshaCta';
import { DailySection } from '@/features/home/DailySection';
import { HoroscopeSection } from '@/features/home/HoroscopeSection';
import { ShopSection } from '@/features/home/ShopSection';
import { TodayHero } from '@/features/home/TodayHero';
import { ToolsSection } from '@/features/home/ToolsSection';
import { useMe } from '@/features/me/api';
import { getDeviceLocation } from '@/features/places/deviceLocation';
import { usePanchangPlace } from '@/stores/panchangPlace';
import { colors } from '@/theme';

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);
  const [scrollY] = useState(() => new Animated.Value(0));
  // Transparent over the hero at rest (so its gradient shows through), solid navy once content scrolls under it.
  const barOpacity = scrollY.interpolate({
    inputRange: [0, 48],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });
  const [headerHeight, setHeaderHeight] = useState(insets.top + 10 + 56);

  const { t } = useTranslation();
  const me = useMe().data;
  const name = me?.name?.trim();
  useFocusEffect(
    useCallback(() => {
      setStatusBarStyle('light');
      return () => setStatusBarStyle('dark');
    }, []),
  );
  useAutoDetectPanchangPlace();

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
      <Animated.ScrollView
        style={styles.flex}
        scrollEventThrottle={16}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], {
          useNativeDriver: true,
        })}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void refresh()}
            colors={[colors.goldDeep]}
            progressViewOffset={headerHeight}
          />
        }
      >
        {/* Same indigo as the hero's top, so pull-to-refresh / iOS bounce never shows ivory. */}
        <View pointerEvents="none" style={styles.overscroll} />
        <TodayHero topInset={headerHeight} />
        {/* What the app sells first (consultations, shop), then free tools that bring people back. */}
        <BookingSection />
        <ShopSection />
        <ToolsSection />
        <DoshaCta />
        <HoroscopeSection />
        <DailySection />
      </Animated.ScrollView>
      {/* Pinned over the scroll view so the profile row stays at the top while content scrolls under it. */}
      <View
        style={[styles.header, { paddingTop: insets.top + 10 }]}
        onLayout={(e) => setHeaderHeight(Math.round(e.nativeEvent.layout.height))}
      >
        <Animated.View pointerEvents="none" style={[styles.headerBg, { opacity: barOpacity }]} />
        <View style={styles.greeting}>
          <ProfileAvatar name={name} photoUrl={me?.photoUrl} />
          <View style={styles.greetingText}>
            {name ? (
              <AppText variant="caption" color="gold" numberOfLines={1}>
                {t('home.greetingNoName')}
              </AppText>
            ) : null}
            <SerifText
              size={28}
              color="ivory"
              numberOfLines={1}
              adjustsFontSizeToFit
              accessibilityRole="header"
            >
              {name || t('home.greetingNoName')}
            </SerifText>
          </View>
          <View style={styles.headerActions}>
            <NotificationBell />
          </View>
        </View>
      </View>
      <ComingSoonSheet />
    </View>
  );
}

/** Set the panchang place from the device GPS when the user has not picked one yet. */
function useAutoDetectPanchangPlace() {
  const place = usePanchangPlace((s) => s.place);
  useEffect(() => {
    if (place) return;
    let cancelled = false;
    getDeviceLocation()
      .then((loc) => {
        if (cancelled || !loc) return;
        usePanchangPlace.getState().setPlace({
          placeName: loc.placeName,
          latitude: loc.latitude,
          longitude: loc.longitude,
          timeZoneId: loc.timeZoneId,
        });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [place]);
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.ivory },
  flex: { flex: 1 },
  content: { paddingBottom: 24 },
  overscroll: {
    position: 'absolute',
    top: -1200,
    left: 0,
    right: 0,
    height: 1200,
    backgroundColor: HERO_GRADIENT[0],
  },
  header: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 10,
    paddingBottom: 14,
  },
  headerBg: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#1F2252',
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  greeting: { flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 20 },
  greetingText: { flex: 1, minWidth: 0 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
