import { Stack } from 'expo-router';
import { useEffect } from 'react';
import { useLanguage } from '@/components/useLanguage';
import { updateMe, useMe } from '@/features/me/api';
import { useOpenPendingNotification } from '@/features/notifications/useNotificationTaps';
import { useRegisterPushDevice } from '@/features/notifications/useRegisterPushDevice';
import { usePendingPaymentRecheck } from '@/features/payments/usePayment';
import { setCrashReportingUser } from '@/lib/crashReporting';
import { useSession } from '@/stores/session';
import { colors } from '@/theme';

/** Signed-in area. Shows profile setup when the profile is not yet complete. */
export default function AppLayout() {
  useSyncLanguageToProfile();
  usePendingPaymentRecheck();
  useRegisterPushDevice();
  useCrashReportingUser();
  const profileComplete = useSession((s) => s.profileComplete);
  const signedIn = useSession((s) => s.status === 'signedIn');
  const needsSetup = signedIn && !profileComplete;
  useOpenPendingNotification(signedIn && !needsSetup);

  return (
    <Stack
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}
    >
      <Stack.Protected guard={needsSetup}>
        <Stack.Screen name="profile-setup" />
      </Stack.Protected>
      <Stack.Protected guard={!needsSetup}>
        <Stack.Screen name="(tabs)" />
      </Stack.Protected>
    </Stack>
  );
}

/** The language picked on this device is saved to the profile (used for notifications later). */
function useSyncLanguageToProfile() {
  const language = useLanguage();
  const { data: me, refetch } = useMe();
  useEffect(() => {
    if (!me?.name || me.preferredLanguage === language) return;
    updateMe({ name: me.name, email: me.email, gender: me.gender, preferredLanguage: language })
      .then(() => refetch())
      .catch(() => undefined); // retried on the next change or app start
  }, [me, language, refetch]);
}

/** Crash reports name the signed-in account by its internal id (never the phone number). */
function useCrashReportingUser() {
  const { data: me } = useMe();
  const userId = me?.id ?? null;
  useEffect(() => {
    void setCrashReportingUser(userId);
  }, [userId]);
}
