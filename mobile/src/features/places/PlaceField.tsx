import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { TextField } from '@/components/TextField';
import { isSearchable, usePlaceSearch } from '@/features/places/api';
import { useDebouncedValue } from '@/lib/useDebouncedValue';
import { colors, radius, spacing, touchTarget } from '@/theme';

export interface SelectedPlace {
  placeName: string;
  latitude: number;
  longitude: number;
  timeZoneId: string;
}

interface PlaceFieldProps {
  label: string;
  value: SelectedPlace | null;
  onChange: (place: SelectedPlace | null) => void;
  error?: string | undefined;
}

const DEBOUNCE_MS = 350;

/** Birth place search via GET /places/search (GeoNames), debounced. */
export function PlaceField({ label, value, onChange, error }: PlaceFieldProps) {
  const { t } = useTranslation();
  const [text, setText] = useState('');
  const query = useDebouncedValue(text, DEBOUNCE_MS);
  const search = usePlaceSearch(value ? '' : query);

  if (value) {
    return (
      <View style={styles.container}>
        <AppText variant="label">{label}</AppText>
        <View style={styles.selected}>
          <Ionicons name="location" size={20} color={colors.primary} />
          <AppText style={styles.flex}>{value.placeName}</AppText>
          <Button
            title={t('common.change')}
            variant="ghost"
            fullWidth={false}
            onPress={() => {
              setText('');
              onChange(null);
            }}
          />
        </View>
      </View>
    );
  }

  const searchable = isSearchable(query);
  const results = searchable ? (search.data ?? []) : [];

  return (
    <View style={styles.container}>
      <TextField
        label={label}
        value={text}
        onChangeText={setText}
        placeholder={t('birthProfile.placePlaceholder')}
        autoCorrect={false}
        autoComplete="off"
        error={error}
        hint={t('birthProfile.placeHint')}
      />
      {searchable && search.isFetching && results.length === 0 && (
        <ActivityIndicator color={colors.primary} style={styles.spinner} />
      )}
      {searchable && search.isError && (
        <AppText variant="caption" color="error">
          {t('birthProfile.placeSearchFailed')}
        </AppText>
      )}
      {searchable && search.isSuccess && !search.isPlaceholderData && results.length === 0 && (
        <AppText variant="caption" color="textMuted">
          {t('birthProfile.placeNoResults')}
        </AppText>
      )}
      {results.length > 0 && (
        <View style={styles.results}>
          {results.map((place) => (
            <Pressable
              key={place.id}
              accessibilityRole="button"
              onPress={() =>
                onChange({
                  placeName: place.displayName,
                  latitude: place.latitude,
                  longitude: place.longitude,
                  timeZoneId: place.timeZoneId,
                })
              }
              style={({ pressed }) => [styles.result, pressed && styles.pressed]}
            >
              <Ionicons name="location-outline" size={18} color={colors.textMuted} />
              <AppText style={styles.flex}>{place.displayName}</AppText>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.xs },
  flex: { flex: 1 },
  spinner: { alignSelf: 'flex-start', marginVertical: spacing.sm },
  selected: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: touchTarget,
    paddingLeft: spacing.md,
    borderWidth: 1,
    borderRadius: radius.md,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  results: {
    borderWidth: 1,
    borderRadius: radius.md,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  result: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: touchTarget,
    paddingHorizontal: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  pressed: { backgroundColor: colors.surfaceMuted },
});
