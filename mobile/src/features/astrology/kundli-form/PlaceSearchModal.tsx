import { Ionicons } from '@expo/vector-icons';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  type TextInputInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/AppText';
import { useLanguage } from '@/components/useLanguage';
import { SerifText } from '@/features/home/ui';
import { isSearchable, usePlaceSearch, type Place } from '@/features/places/api';
import type { SelectedPlace } from '@/features/places/PlaceField';
import { useDebouncedValue } from '@/lib/useDebouncedValue';
import { colors, fontFamily, maxFontSizeMultiplier } from '@/theme';

const DEBOUNCE_MS = 350;
// Searched by their English names (what the place index holds); labels are translated.
const POPULAR = [
  'Delhi',
  'Mumbai',
  'Kolkata',
  'Chennai',
  'Varanasi',
  'Jaipur',
  'Patna',
  'Bhopal',
  // Abroad, for births outside India.
  'Dubai',
  'London',
  'New York',
  'Singapore',
] as const;

const coord = (value: number, pos: string, neg: string) =>
  `${Math.abs(value).toFixed(2)}° ${value >= 0 ? pos : neg}`;

interface PlaceSearchModalProps {
  visible: boolean;
  onClose: () => void;
  onSelect: (place: SelectedPlace) => void;
  /** Screen title; defaults to the birth place label. */
  title?: string;
}

/** Full-screen birth place search (GET /places/search), with popular cities as shortcuts. */
export function PlaceSearchModal({ visible, onClose, onSelect, title }: PlaceSearchModalProps) {
  const { t } = useTranslation();
  const language = useLanguage();
  const insets = useSafeAreaInsets();
  const input = useRef<TextInputInstance>(null);
  const [text, setText] = useState('');
  const query = useDebouncedValue(text, DEBOUNCE_MS);
  const search = usePlaceSearch(query);

  const searchable = isSearchable(query);
  const results = searchable ? (search.data ?? []) : [];
  const typed = text.trim();

  const pick = (place: Place) => {
    onSelect({
      placeName: place.displayName,
      latitude: place.latitude,
      longitude: place.longitude,
      timeZoneId: place.timeZoneId,
    });
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
      onShow={() => {
        setTimeout(() => input.current?.focus(), 150);
      }}
    >
      <View style={styles.root}>
        <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
          <View style={styles.titleRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('common.back')}
              onPress={onClose}
              hitSlop={4}
              style={({ pressed }) => [styles.back, pressed && styles.pressed]}
            >
              <Ionicons name="chevron-back" size={20} color={colors.gold} />
            </Pressable>
            <SerifText size={26} color="ivory" accessibilityRole="header" style={styles.flex}>
              {title ?? t('kundliForm.place')}
            </SerifText>
          </View>
          <View style={styles.searchBox}>
            <Ionicons name="search" size={20} color={colors.goldDeep} />
            <TextInput
              ref={input}
              value={text}
              onChangeText={setText}
              placeholder={t('kundliForm.placeSearch.placeholder')}
              placeholderTextColor={colors.textMuted}
              accessibilityLabel={title ?? t('kundliForm.place')}
              autoCorrect={false}
              autoComplete="off"
              returnKeyType="search"
              maxFontSizeMultiplier={maxFontSizeMultiplier}
              style={[styles.searchInput, { fontFamily: fontFamily(language, 'bold') }]}
            />
            {text.length > 0 && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('kundliForm.placeSearch.clear')}
                onPress={() => {
                  setText('');
                  input.current?.focus();
                }}
                style={({ pressed }) => [styles.clear, pressed && styles.pressed]}
              >
                <Ionicons name="close" size={16} color={colors.ink} />
              </Pressable>
            )}
          </View>
          <AppText variant="caption" color="lavender">
            {t('kundliForm.placeSearch.hint')}
          </AppText>
        </View>

        <ScrollView
          style={styles.flex}
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}
          keyboardShouldPersistTaps="handled"
        >
          {searchable && (
            <View style={styles.section}>
              <AppText variant="caption" weight="bold" color="goldDeep" style={styles.eyebrow}>
                {t('kundliForm.placeSearch.results').toUpperCase()}
              </AppText>
              {search.isFetching && results.length === 0 && (
                <ActivityIndicator color={colors.gold} style={styles.spinner} />
              )}
              {search.isError && (
                <AppText variant="caption" color="error">
                  {t('birthProfile.placeSearchFailed')}
                </AppText>
              )}
              {search.isSuccess && !search.isPlaceholderData && results.length === 0 && (
                <AppText variant="caption" color="inkMuted">
                  {t('birthProfile.placeNoResults')}
                </AppText>
              )}
              {results.length > 0 && (
                <View style={styles.results}>
                  {results.map((place, i) => (
                    <ResultRow
                      key={place.id}
                      place={place}
                      query={typed}
                      first={i === 0}
                      last={i === results.length - 1}
                      onPress={() => pick(place)}
                    />
                  ))}
                </View>
              )}
              <View style={styles.note}>
                <Ionicons name="information-circle-outline" size={16} color={colors.inkMuted} />
                <AppText variant="caption" color="inkMuted" style={styles.flex}>
                  {t('kundliForm.placeSearch.notFound')}
                </AppText>
              </View>
            </View>
          )}

          <View style={styles.section}>
            <AppText variant="caption" weight="bold" color="goldDeep" style={styles.eyebrow}>
              {t('kundliForm.placeSearch.popular').toUpperCase()}
            </AppText>
            <View style={styles.chips}>
              {POPULAR.map((city) => (
                <Pressable
                  key={city}
                  accessibilityRole="button"
                  onPress={() => setText(city)}
                  style={({ pressed }) => [styles.chip, pressed && styles.chipPressed]}
                >
                  <AppText variant="caption" weight="bold" color="ink">
                    {t(`kundliForm.cities.${city}`)}
                  </AppText>
                </Pressable>
              ))}
            </View>
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}

function ResultRow({
  place,
  query,
  first,
  last,
  onPress,
}: {
  place: Place;
  query: string;
  first: boolean;
  last: boolean;
  onPress: () => void;
}) {
  // Gold highlight on the part of the name that matches what was typed.
  const typedName = (query.split(',')[0] ?? '').trim();
  const matches =
    typedName.length > 0 && place.name.toLowerCase().startsWith(typedName.toLowerCase());
  const head = matches ? place.name.slice(0, typedName.length) : '';
  const tail = matches ? place.name.slice(typedName.length) : place.name;
  const region = [place.district !== place.name ? place.district : null, place.state, place.country]
    .filter((part): part is string => Boolean(part))
    .join(', ');

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={place.displayName}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        first && styles.rowFirst,
        !last && styles.rowDivider,
        pressed && styles.rowPressed,
      ]}
    >
      <Ionicons name="location-outline" size={18} color={colors.goldDeep} />
      <View style={styles.flex}>
        <AppText weight="bold" color="ink" numberOfLines={1}>
          {head.length > 0 && (
            <AppText weight="bold" color="goldDeep">
              {head}
            </AppText>
          )}
          {tail}
        </AppText>
        <AppText variant="caption" color="inkMuted" numberOfLines={1}>
          {region}
        </AppText>
      </View>
      <View style={styles.coords}>
        <AppText variant="caption" color="inkMuted" align="right">
          {coord(place.latitude, 'N', 'S')}
        </AppText>
        <AppText variant="caption" color="inkMuted" align="right">
          {coord(place.longitude, 'E', 'W')}
        </AppText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1, minWidth: 0 },
  header: {
    backgroundColor: colors.night,
    paddingHorizontal: 20,
    paddingBottom: 18,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    gap: 12,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  back: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: 'rgba(214,174,104,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 56,
    paddingLeft: 16,
    paddingRight: 8,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: colors.gold,
    backgroundColor: colors.surface,
    boxShadow: '0 0 0 4px rgba(214,174,104,0.25)',
  },
  searchInput: { flex: 1, fontSize: 17, color: colors.ink, paddingVertical: 0 },
  clear: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.goldWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: { padding: 20, gap: 24 },
  section: { gap: 10 },
  eyebrow: { letterSpacing: 1 },
  spinner: { alignSelf: 'flex-start', marginVertical: 8 },
  results: {
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.surface,
    overflow: 'hidden',
    boxShadow: '0 8px 22px rgba(16,21,43,0.05)',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 72,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  rowFirst: { backgroundColor: '#FFFBF2' },
  rowDivider: { borderBottomWidth: 1, borderBottomColor: colors.rowDivider },
  rowPressed: { backgroundColor: colors.goldWash },
  coords: { alignItems: 'flex-end' },
  note: { flexDirection: 'row', gap: 8, paddingHorizontal: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    height: 40,
    paddingHorizontal: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.surface,
    justifyContent: 'center',
  },
  chipPressed: { backgroundColor: colors.goldWash },
  pressed: { opacity: 0.7 },
});
