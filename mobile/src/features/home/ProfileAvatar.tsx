import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Image, Pressable, StyleSheet } from 'react-native';
import { SerifText } from '@/features/home/ui';
import { colors } from '@/theme';

/**
 * Gold-ringed profile button for the Home header: the profile photo when there is one, else the
 * name's initial, else a person icon. Opens the Profile tab.
 */
export function ProfileAvatar({
  name,
  photoUrl,
}: {
  name: string | undefined;
  photoUrl?: string | null;
}) {
  const { t } = useTranslation();
  const initial = name ? name.charAt(0).toUpperCase() : '';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('home.openProfile')}
      onPress={() => router.navigate('/profile')}
      hitSlop={6}
      style={({ pressed }) => [styles.avatar, pressed && styles.pressed]}
    >
      {photoUrl ? (
        <Image source={{ uri: photoUrl }} style={styles.photo} accessibilityIgnoresInvertColors />
      ) : initial ? (
        <SerifText size={22} color="gold" style={styles.initial}>
          {initial}
        </SerifText>
      ) : (
        <Ionicons name="person-outline" size={22} color={colors.gold} />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 2,
    borderColor: colors.gold,
    backgroundColor: colors.nightRaised,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  photo: { width: '100%', height: '100%' },
  initial: { lineHeight: 30, includeFontPadding: false },
  pressed: { opacity: 0.7 },
});
