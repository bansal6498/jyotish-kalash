import { Stack } from 'expo-router';
import { usePreferences } from '@/stores/preferences';
import { useSession } from '@/stores/session';
import { colors } from '@/theme';

export default function AuthLayout() {
  const signedIn = useSession((s) => s.status === 'signedIn');
  const languageChosen = usePreferences((s) => s.language !== null);

  return (
    <Stack
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}
    >
      <Stack.Protected guard={!signedIn && !languageChosen}>
        <Stack.Screen name="language" />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn && languageChosen}>
        <Stack.Screen name="phone" />
        <Stack.Screen name="otp" />
      </Stack.Protected>
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="profile-setup" />
      </Stack.Protected>
    </Stack>
  );
}
