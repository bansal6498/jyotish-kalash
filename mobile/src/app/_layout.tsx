import '@/i18n';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { setStatusBarStyle } from 'expo-status-bar';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppSplash } from '@/components/AppSplash';
import { ToastHost } from '@/components/Toast';
import { AppGate } from '@/features/app-config/AppGate';
import { useNotificationTaps } from '@/features/notifications/useNotificationTaps';
import { startCrashReporting } from '@/lib/crashReporting';
import { persistOptions, queryClient } from '@/lib/queryClient';
import { usePreferences } from '@/stores/preferences';
import { useSession } from '@/stores/session';
import { colors } from '@/theme';
import { useAppFonts } from '@/theme/useAppFonts';

// The native splash stays until AppSplash has drawn the same emblem, then AppSplash plays its intro
// and stays until the stored session and language are loaded. The navigator mounts underneath the
// whole time (Expo Router needs it); guard changes during loading happen behind the splash.
void SplashScreen.preventAutoHideAsync();

// Default: dark icons for the ivory pages. Navy screens switch to light while focused. Set once here,
// not with a <StatusBar> element, which re-applies its style on every re-render of this layout and
// would override the style a focused screen has set.
setStatusBarStyle('dark');

/** Listens for notification taps and pushes while the app is open; needs the query client. */
function NotificationTaps() {
  useNotificationTaps();
  return null;
}

/**
 * Expo Router's own provider reports zero insets on the web (it avoids measuring during hydration).
 * An installed iOS web app draws under the status bar and home indicator, so the screens need the real
 * env(safe-area-inset-*) values; this provider measures them. Native already has the real provider.
 */
function WebSafeArea({ children }: { children: ReactNode }) {
  return Platform.OS === 'web' ? <SafeAreaProvider>{children}</SafeAreaProvider> : <>{children}</>;
}

export default function RootLayout() {
  const status = useSession((s) => s.status);
  const guest = usePreferences((s) => s.guest);
  const preferencesLoaded = usePreferences((s) => s.hydrated);
  // Native fonts are embedded; the web loads them first so text doesn't re-flow under the splash.
  const fontsLoaded = useAppFonts();
  const ready = status !== 'loading' && preferencesLoaded && fontsLoaded;

  useEffect(() => {
    void startCrashReporting();
    void useSession.getState().bootstrap();
  }, []);

  const [splashVisible, setSplashVisible] = useState(true);
  const hideSplash = useCallback(() => setSplashVisible(false), []);

  // Logged in, or skipped login (guest). Name and birth details are optional, so there is no setup step.
  const inApp = status === 'signedIn' || (status === 'signedOut' && guest);

  return (
    <PersistQueryClientProvider client={queryClient} persistOptions={persistOptions}>
      <WebSafeArea>
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: colors.background },
          }}
        >
          {/* Language → phone → OTP (or skip). */}
          <Stack.Protected guard={!inApp}>
            <Stack.Screen name="(auth)" />
          </Stack.Protected>
          {/* Tabs and the signed-in stack screens. */}
          <Stack.Protected guard={inApp}>
            <Stack.Screen name="(app)" />
          </Stack.Protected>
        </Stack>
        <NotificationTaps />
        {/* Forced update or maintenance (GET /app-config) covers everything under the splash. */}
        <AppGate />
        <ToastHost />
        {splashVisible && <AppSplash ready={ready} onFinish={hideSplash} />}
      </WebSafeArea>
    </PersistQueryClientProvider>
  );
}
