import { Stack } from 'expo-router';
import { useEffect } from 'react';
import { useLanguage } from '@/components/useLanguage';
import { updateMe, useMe } from '@/features/me/api';
import { usePendingPaymentRecheck } from '@/features/payments/usePayment';
import { colors } from '@/theme';

/** Signed-in area. Every screen lives in a tab's own stack, so the tab bar is always shown. */
export default function AppLayout() {
  useSyncLanguageToProfile();
  usePendingPaymentRecheck();
  return (
    <Stack
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}
    />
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
