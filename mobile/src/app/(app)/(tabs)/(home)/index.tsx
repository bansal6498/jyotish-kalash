import { useQueryClient } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { setStatusBarStyle } from 'expo-status-bar';
import { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BookingSection } from '@/features/home/BookingSection';
import { DailySection } from '@/features/home/DailySection';
import { HoroscopeSection } from '@/features/home/HoroscopeSection';
import { ShopSection } from '@/features/home/ShopSection';
import { TodayHero } from '@/features/home/TodayHero';
import { ToolsSection } from '@/features/home/ToolsSection';
import { colors } from '@/theme';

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
        <TodayHero topInset={insets.top} />
        {/* What the app sells first (consultations, shop), then free tools that bring people back. */}
        <BookingSection />
        <ShopSection />
        <ToolsSection />
        <HoroscopeSection />
        <DailySection />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.ivory },
  flex: { flex: 1 },
  content: { paddingBottom: 24 },
});
