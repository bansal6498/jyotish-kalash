import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NavyHeader } from '@/components/NavyHeader';
import { ProfileAvatar } from '@/features/home/ProfileAvatar';
import { NotificationBell } from '@/features/notifications/ui';
import { BookingSection } from '@/features/home/BookingSection';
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

  const { t } = useTranslation();
  const me = useMe().data;
  const name = me?.name?.trim();
  // Height of the fixed header; the content starts under it and scrolls beneath its rounded edge.
  const [headerHeight, setHeaderHeight] = useState(insets.top + 72);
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
      <ScrollView
        style={styles.flex}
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
        {/* Navy that continues above the hero so pull-to-refresh / iOS bounce never shows ivory. */}
        <View pointerEvents="none" style={styles.overscroll} />
        <TodayHero topInset={headerHeight} />
        {/* What the app sells first (consultations, shop), then free tools that bring people back. */}
        <BookingSection />
        <ShopSection />
        <ToolsSection />
        <HoroscopeSection />
        <DailySection />
      </ScrollView>
      {/* Fixed, same navy header as the other tabs: only the content below it scrolls. */}
      <View style={styles.header} onLayout={(e) => setHeaderHeight(e.nativeEvent.layout.height)}>
        <NavyHeader
          eyebrow={name ? t('home.greetingNoName') : undefined}
          title={name || t('home.greetingNoName')}
          titleSize={28}
          back={false}
          right={
            <View style={styles.headerActions}>
              <NotificationBell />
              <ProfileAvatar name={name} photoUrl={me?.photoUrl} />
            </View>
          }
        />
      </View>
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
    backgroundColor: colors.night,
  },
  header: { position: 'absolute', top: 0, left: 0, right: 0 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
