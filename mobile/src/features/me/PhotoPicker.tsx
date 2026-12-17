import * as ImagePicker from 'expo-image-picker';
import { useTranslation } from 'react-i18next';
import { Image, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { showToast } from '@/components/Toast';
import { useRemovePhoto, useSetPhoto } from '@/features/me/api';
import { errorMessage } from '@/lib/errors';
import { colors } from '@/theme';

const SIZE = 96;

/** Profile picture on Edit Profile: pick from the gallery (square crop), or remove. Saves right away. */
export function PhotoPicker({
  photoUrl,
  name,
}: {
  photoUrl: string | null | undefined;
  name: string | null;
}) {
  const { t } = useTranslation();
  const setPhoto = useSetPhoto();
  const removePhoto = useRemovePhoto();
  const busy = setPhoto.isPending || removePhoto.isPending;

  const pick = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      showToast(t('profile.photoPermission'), 'error');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });
    const asset = result.canceled ? undefined : result.assets[0];
    if (!asset) return;
    try {
      await setPhoto.mutateAsync({ uri: asset.uri, mimeType: asset.mimeType });
    } catch (error) {
      showToast(`${t('profile.photoError')}: ${errorMessage(error, t)}`, 'error');
    }
  };

  const remove = async () => {
    try {
      await removePhoto.mutateAsync();
    } catch {
      showToast(t('profile.photoError'), 'error');
    }
  };

  const initial = name?.trim().charAt(0).toUpperCase();
  return (
    <View style={styles.container}>
      <View style={styles.circle}>
        {photoUrl ? (
          <Image source={{ uri: photoUrl }} style={styles.photo} accessibilityIgnoresInvertColors />
        ) : (
          <AppText variant="title" color="gold">
            {initial ?? ''}
          </AppText>
        )}
      </View>
      <View style={styles.actions}>
        <Button
          title={photoUrl ? t('profile.photoChange') : t('profile.photoAdd')}
          variant="secondary"
          loading={busy}
          onPress={() => void pick()}
        />
        {photoUrl ? (
          <Button
            title={t('profile.photoRemove')}
            variant="ghost"
            disabled={busy}
            onPress={() => void remove()}
          />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: 'center', gap: 12 },
  circle: {
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    borderWidth: 2,
    borderColor: colors.gold,
    backgroundColor: colors.nightRaised,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  photo: { width: '100%', height: '100%' },
  actions: { alignItems: 'center', gap: 4 },
});
