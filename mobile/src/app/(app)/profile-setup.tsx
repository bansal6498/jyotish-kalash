import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { showToast } from '@/components/Toast';
import { NAVY_HEADER_RADIUS, NavyHeader } from '@/components/NavyHeader';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import {
  FieldError,
  FieldLabel,
  NameInput,
  PickerBox,
  PlaceBox,
} from '@/features/astrology/kundli-form/parts';
import { DateSheet } from '@/features/astrology/kundli-form/DateSheet';
import { TimeSheet } from '@/features/astrology/kundli-form/TimeSheet';
import { PlaceSearchModal } from '@/features/astrology/kundli-form/PlaceSearchModal';
import type { SelectedPlace } from '@/features/places/PlaceField';
import { getDeviceLocation } from '@/features/places/deviceLocation';
import { updateMe, useMe } from '@/features/me/api';
import { createBirthProfile } from '@/features/birth-profiles/api';
import { useLanguage } from '@/components/useLanguage';
import { usePanchangPlace } from '@/stores/panchangPlace';
import { useSession } from '@/stores/session';
import { formatDisplayTime, formatShortDate } from '@/lib/dates';
import { errorMessage } from '@/lib/errors';
import { colors } from '@/theme';

export default function ProfileSetupScreen() {
  const { t, i18n } = useTranslation();
  const language = useLanguage();
  const { data: me } = useMe();

  const [name, setName] = useState(me?.name ?? '');
  const [email, setEmail] = useState(me?.email ?? '');
  const [place, setPlace] = useState<SelectedPlace | null>(null);
  const [birthDate, setBirthDate] = useState<string | null>(null);
  const [birthTime, setBirthTime] = useState<string | null>(null);
  const [sheet, setSheet] = useState<'place' | 'date' | 'time' | null>(null);
  const [saving, setSaving] = useState(false);
  const [nameError, setNameError] = useState<string | undefined>();
  const [locationStatus, setLocationStatus] = useState<'detecting' | 'done' | 'failed'>(
    'detecting',
  );

  // Auto-detect location on mount
  useEffect(() => {
    let cancelled = false;
    getDeviceLocation()
      .then((loc) => {
        if (cancelled) return;
        if (loc) {
          setPlace({
            placeName: loc.placeName,
            latitude: loc.latitude,
            longitude: loc.longitude,
            timeZoneId: loc.timeZoneId,
          });
          // Also set panchang place
          usePanchangPlace.getState().setPlace({
            placeName: loc.placeName,
            latitude: loc.latitude,
            longitude: loc.longitude,
            timeZoneId: loc.timeZoneId,
          });
          setLocationStatus('done');
        } else {
          setLocationStatus('failed');
        }
      })
      .catch(() => {
        if (!cancelled) setLocationStatus('failed');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const save = async () => {
    const trimmed = name.trim();
    if (trimmed.length < 2) {
      setNameError(t('validation.nameLength'));
      return;
    }
    setNameError(undefined);
    setSaving(true);

    try {
      // 1. Update profile (name + email) — the server marks profileComplete when a name is set
      const updated = await updateMe({
        name: trimmed,
        email: email.trim() || null,
        gender: me?.gender ?? null,
        preferredLanguage: me?.preferredLanguage ?? (language as 'en' | 'hi'),
      });

      // 2. If city is set, save to panchang place
      if (place) {
        usePanchangPlace.getState().setPlace({
          placeName: place.placeName,
          latitude: place.latitude,
          longitude: place.longitude,
          timeZoneId: place.timeZoneId,
        });
      }

      // 3. If we have enough data, create a birth profile
      if (place && birthDate) {
        try {
          await createBirthProfile({
            name: trimmed,
            gender: me?.gender ?? 'other',
            birthDate,
            birthTime,
            timeUnknown: birthTime === null,
            placeName: place.placeName,
            latitude: place.latitude,
            longitude: place.longitude,
            timeZoneId: place.timeZoneId,
            isPrimary: true,
          });
        } catch {
          // Birth profile creation is best-effort; profile is still complete
        }
      }

      // 4. Sync the profileComplete flag from the server response
      await useSession.getState().setProfileComplete(updated.profileComplete || true);
      showToast(t('toast.saved'));
      router.replace('/(app)/(tabs)/(home)');
    } catch (err) {
      showToast(errorMessage(err, t), 'error');
    } finally {
      setSaving(false);
    }
  };

  const skip = async () => {
    // Set panchang place if detected
    if (place) {
      usePanchangPlace.getState().setPlace({
        placeName: place.placeName,
        latitude: place.latitude,
        longitude: place.longitude,
        timeZoneId: place.timeZoneId,
      });
    }
    await useSession.getState().setProfileComplete(true);
    router.replace('/(app)/(tabs)/(home)');
  };

  return (
    <Screen
      headerOverlap={NAVY_HEADER_RADIUS}
      edges={[]}
      header={
        <NavyHeader
          title={t('profileSetup.title')}
          subtitle={t('profileSetup.subtitle')}
          back={false}
        />
      }
      footer={
        <View style={styles.footer}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: saving, busy: saving }}
            disabled={saving}
            onPress={() => void save()}
            style={({ pressed }) => [styles.cta, (pressed || saving) && styles.pressed]}
          >
            {saving && <ActivityIndicator color={colors.night} />}
            <AppText weight="bold" color="night" size={17} numberOfLines={1}>
              {t('profileSetup.save')}
            </AppText>
            {!saving && <Ionicons name="arrow-forward" size={19} color={colors.night} />}
          </Pressable>
          <Pressable
            accessibilityRole="button"
            disabled={saving}
            onPress={() => void skip()}
            hitSlop={6}
            style={({ pressed }) => [styles.skipBtn, pressed && styles.pressed]}
          >
            <AppText weight="bold" color="goldDeep">
              {t('profileSetup.skip')}
            </AppText>
          </Pressable>
        </View>
      }
    >
      <View style={styles.card}>
        {/* Name */}
        <View style={styles.field}>
          <FieldLabel>{t('profileSetup.name')}</FieldLabel>
          <NameInput
            label={t('profileSetup.name')}
            value={name}
            onChangeText={(v) => {
              setName(v);
              if (nameError) setNameError(undefined);
            }}
            placeholder={t('profileSetup.namePlaceholder')}
            error={nameError !== undefined}
          />
          <FieldError message={nameError} />
        </View>

        {/* Email (optional) */}
        <View style={styles.field}>
          <TextField
            label={t('profileSetup.email')}
            optionalLabel={t('common.optional')}
            value={email}
            onChangeText={setEmail}
            placeholder={t('profileSetup.emailPlaceholder')}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            maxLength={256}
          />
        </View>

        {/* City (optional — auto-detected) */}
        <View style={styles.field}>
          <View style={styles.labelRow}>
            <FieldLabel>{t('profileSetup.city')}</FieldLabel>
            <AppText variant="caption" color="inkMuted">
              {t('common.optional')}
            </AppText>
          </View>
          {locationStatus === 'detecting' && !place && (
            <View style={styles.detectRow}>
              <ActivityIndicator size="small" color={colors.goldDeep} />
              <AppText variant="caption" color="inkMuted">
                {t('profileSetup.locationDetecting')}
              </AppText>
            </View>
          )}
          <PlaceBox
            label={t('profileSetup.city')}
            place={place}
            onPress={() => setSheet('place')}
          />
          {locationStatus === 'failed' && !place && (
            <AppText variant="caption" color="inkMuted">
              {t('profileSetup.locationFailed')}
            </AppText>
          )}
        </View>

        {/* DOB and Time of Birth (optional) */}
        <View style={styles.field}>
          <View style={styles.twoCol}>
            <View style={styles.col}>
              <View style={styles.labelRow}>
                <FieldLabel>{t('profileSetup.dob')}</FieldLabel>
                <AppText variant="caption" color="inkMuted">
                  {t('common.optional')}
                </AppText>
              </View>
              <PickerBox
                icon="calendar-outline"
                accessibilityLabel={t('profileSetup.dob')}
                value={birthDate ? formatShortDate(birthDate, i18n.language) : undefined}
                placeholder={t('birthProfile.selectDate')}
                highlight
                onPress={() => setSheet('date')}
              />
            </View>
            <View style={styles.col}>
              <View style={styles.labelRow}>
                <FieldLabel>{t('profileSetup.tob')}</FieldLabel>
                <AppText variant="caption" color="inkMuted">
                  {t('common.optional')}
                </AppText>
              </View>
              <PickerBox
                icon="time-outline"
                accessibilityLabel={t('profileSetup.tob')}
                value={birthTime ? formatDisplayTime(birthTime, i18n.language) : undefined}
                placeholder={t('birthProfile.selectTime')}
                highlight={birthDate != null}
                onPress={() => setSheet('time')}
              />
            </View>
          </View>
          <AppText variant="caption" color="inkMuted">
            {t('profileSetup.tobTip')}
          </AppText>
        </View>
      </View>

      <View style={styles.privacy}>
        <Ionicons name="lock-closed-outline" size={15} color={colors.inkMuted} />
        <AppText variant="caption" color="inkMuted" style={styles.flex}>
          {t('profileSetup.privacy')}
        </AppText>
      </View>

      {/* Sheets */}
      {sheet === 'place' && (
        <PlaceSearchModal
          visible
          onClose={() => setSheet(null)}
          onSelect={(p) => {
            setPlace(p);
            setSheet(null);
          }}
        />
      )}
      {sheet === 'date' && (
        <DateSheet
          visible
          value={birthDate}
          onClose={() => setSheet(null)}
          onSave={(date) => {
            setBirthDate(date);
            setSheet(null);
          }}
        />
      )}
      {sheet === 'time' && (
        <TimeSheet
          visible
          value={birthTime}
          onClose={() => setSheet(null)}
          onSave={(time) => {
            setBirthTime(time);
            setSheet(null);
          }}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.75 },
  card: {
    gap: 18,
    padding: 16,
    borderRadius: 22,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.hairline,
    boxShadow: '0 10px 30px rgba(16,21,43,0.06)',
  },
  field: { gap: 8 },
  labelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  twoCol: { flexDirection: 'row', gap: 10 },
  col: { flex: 1, gap: 8, minWidth: 0 },
  detectRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  privacy: { flexDirection: 'row', gap: 8, paddingHorizontal: 6 },
  footer: { gap: 8, alignItems: 'center' },
  cta: {
    width: '100%',
    height: 56,
    borderRadius: 16,
    backgroundColor: colors.gold,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    boxShadow: '0 10px 22px rgba(214,174,104,0.35)',
  },
  skipBtn: {
    minHeight: 44,
    paddingHorizontal: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
