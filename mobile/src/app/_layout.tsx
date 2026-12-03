import '@/i18n';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { ToastHost } from '@/components/Toast';
import { persistOptions, queryClient } from '@/lib/queryClient';
import { usePreferences } from '@/stores/preferences';
import { useSession } from '@/stores/session';
import { colors } from '@/theme';

// Keep the native splash until the stored session and language are loaded. The navigator still
// mounts underneath (Expo Router needs it); guard changes during loading happen behind the splash.
void SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const status = useSession((s) => s.status);
  const profileComplete = useSession((s) => s.profileComplete);
  const preferencesLoaded = usePreferences((s) => s.hydrated);
  const ready = status !== 'loading' && preferencesLoaded;

  useEffect(() => {
    void useSession.getState().bootstrap();
  }, []);

  useEffect(() => {
    if (ready) SplashScreen.hide();
  }, [ready]);

  const inApp = status === 'signedIn' && profileComplete;

  return (
    <PersistQueryClientProvider client={queryClient} persistOptions={persistOptions}>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}
      >
        {/* Language → phone → OTP → profile setup. */}
        <Stack.Protected guard={!inApp}>
          <Stack.Screen name="(auth)" />
        </Stack.Protected>
        {/* Tabs and the signed-in stack screens. */}
        <Stack.Protected guard={inApp}>
          <Stack.Screen name="(app)" />
        </Stack.Protected>
      </Stack>
      <ToastHost />
    </PersistQueryClientProvider>
  );
}
