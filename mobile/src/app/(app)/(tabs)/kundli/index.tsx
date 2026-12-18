import { Ionicons } from '@expo/vector-icons';
import { zodResolver } from '@hookform/resolvers/zod';
import { router, useFocusEffect, useNavigation } from 'expo-router';
import { useCallback, useEffect, useState, type ComponentProps } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { useFieldError } from '@/components/formErrors';
import { NAVY_HEADER_RADIUS, NavyHeader } from '@/components/NavyHeader';
import { Screen } from '@/components/Screen';
import { useKundliIntent } from '@/stores/kundliIntent';
import { showToast } from '@/components/Toast';
import { useIsOnline } from '@/components/useIsOnline';
import { KUNDLI_PREVIEW_ID, useKundliPreview } from '@/features/astrology/api';
import { DateSheet } from '@/features/astrology/kundli-form/DateSheet';
import {
  FieldError,
  FieldLabel,
  NameInput,
  PickerBox,
  PlaceBox,
  ToggleRow,
} from '@/features/astrology/kundli-form/parts';
import { PlaceSearchModal } from '@/features/astrology/kundli-form/PlaceSearchModal';
import { TimeSheet } from '@/features/astrology/kundli-form/TimeSheet';
import {
  emptyKundliForm,
  kundliFormSchema,
  toBirthDetails,
  type KundliFormValues,
} from '@/features/astrology/kundliFormSchema';
import {
  MAX_BIRTH_PROFILES,
  useBirthProfiles,
  useSaveBirthProfile,
  type BirthProfile,
} from '@/features/birth-profiles/api';
import { findSameBirth } from '@/features/birth-profiles/sameBirth';
import { Gradient, SerifText } from '@/features/home/ui';
import { GENDERS, type Gender } from '@/features/me/api';
import { ApiError } from '@/lib/api';
import { formatDisplayTime, formatShortDate } from '@/lib/dates';
import { errorMessage } from '@/lib/errors';
import { useSignedIn } from '@/stores/session';
import { colors } from '@/theme';

const GENDER_ICONS: Record<Gender, ComponentProps<typeof Ionicons>['name']> = {
  male: 'male-outline',
  female: 'female-outline',
  other: 'person-outline',
};

const fromProfile = (p: BirthProfile, save: boolean): KundliFormValues => ({
  name: p.name,
  gender: p.gender,
  birthDate: p.birthDate,
  birthTime: p.timeUnknown ? null : p.birthTime,
  timeUnknown: p.timeUnknown,
  place: {
    placeName: p.placeName,
    latitude: p.latitude,
    longitude: p.longitude,
    timeZoneId: p.timeZoneId,
  },
  save,
});

/** Kundli tab: enter birth details (optionally saving them) or open a saved Kundli. Guests can't save. */
export default function KundliFormScreen() {
  const { t, i18n } = useTranslation();
  const signedIn = useSignedIn();
  const online = useIsOnline();
  const fieldError = useFieldError();
  const profiles = useBirthProfiles();
  const saveProfile = useSaveBirthProfile(undefined);
  const preview = useKundliPreview();
  const { control, handleSubmit, setValue, reset, formState } = useForm<KundliFormValues>({
    resolver: zodResolver(kundliFormSchema),
    defaultValues: emptyKundliForm,
  });
  const values = useWatch({ control });
  // Home's "Know your Mangal Dosh" asks for a section to open once the Kundli is ready. Taken on
  // every visit, so it applies to this visit only (back from the result, or later visits, get none).
  const [section, setSection] = useState<string | null>(null);
  useFocusEffect(
    useCallback(() => {
      setSection(useKundliIntent.getState().take());
    }, []),
  );
  const [picked, setPicked] = useState<string | null>(null);
  // Leaving the Kundli tab (Home, another footer tab) starts the next visit with an empty form.
  // Opening a Kundli from here only moves within the tab, so Back keeps what was typed.
  const navigation = useNavigation();
  useEffect(
    () =>
      navigation.getParent()?.addListener('blur', () => {
        reset(emptyKundliForm);
        setPicked(null);
      }),
    [navigation, reset],
  );
  const [sheet, setSheet] = useState<'place' | 'date' | 'time' | null>(null);

  const saved = profiles.data ?? [];
  // Quick pick stays highlighted only while the form still holds that person's details.
  const pickedProfile = saved.find((p) => p.id === picked);
  const parsed = kundliFormSchema.safeParse(values);
  const selectedId =
    pickedProfile && parsed.success && findSameBirth([pickedProfile], toBirthDetails(parsed.data))
      ? pickedProfile.id
      : null;
  const atLimit = saved.length >= MAX_BIRTH_PROFILES;
  const timeUnknown = values.timeUnknown === true;

  // Progress: name, gender, place, date and time (or "time not known").
  const filled = [
    (values.name ?? '').trim().length > 0,
    values.gender !== undefined,
    values.place != null,
    values.birthDate != null,
    timeUnknown || values.birthTime != null,
  ].filter(Boolean).length;
  const total = 5;

  const openKundli = (id: string) =>
    router.push({
      pathname: '/kundli/[id]',
      params: section ? { id, section } : { id },
    });

  const submit = handleSubmit(async (form) => {
    const details = toBirthDetails(form);
    try {
      // One saved Kundli per person: if these details are already saved (in any language), open it.
      const existing = findSameBirth(saved, details);
      if (existing) {
        if (existing.id !== picked) showToast(t('kundli.alreadySaved', { name: existing.name }));
        openKundli(existing.id);
      } else if (signedIn && form.save && !atLimit) {
        const created = await saveProfile.mutateAsync({
          ...details,
          isPrimary: saved.length === 0,
        });
        setPicked(created.id);
        openKundli(created.id);
      } else {
        await preview.mutateAsync(details);
        openKundli(KUNDLI_PREVIEW_ID);
      }
    } catch (error) {
      // Saved meanwhile (e.g. on another phone): our list was stale, so reload it and open that one.
      if (error instanceof ApiError && error.code === 'birth_profile.duplicate') {
        const existing = findSameBirth((await profiles.refetch()).data ?? [], details);
        if (existing) {
          openKundli(existing.id);
          return;
        }
      }
      showToast(errorMessage(error, t), 'error');
    }
  });

  const pickProfile = (profile: BirthProfile | null) => {
    setPicked(profile?.id ?? null);
    reset(profile ? fromProfile(profile, values.save ?? true) : emptyKundliForm);
  };

  const place = values.place ?? null;
  const errors = formState.errors;
  const submitting = formState.isSubmitting;

  return (
    <Screen
      headerOverlap={NAVY_HEADER_RADIUS}
      edges={[]}
      contentStyle={styles.screenContent}
      footerStyle={styles.screenFooter}
      header={
        <NavyHeader title={t('kundli.title')} subtitle={t('kundliForm.subtitle')} back={false} />
      }
      footer={
        <View style={styles.footer}>
          {!online && (
            <AppText variant="caption" color="warning" align="center">
              {t('offline.saveDisabled')}
            </AppText>
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: !online || submitting, busy: submitting }}
            disabled={!online || submitting}
            onPress={() => void submit()}
            style={({ pressed }) => [styles.cta, (pressed || !online) && styles.pressed]}
          >
            {submitting && <ActivityIndicator color={colors.night} />}
            <AppText weight="bold" color="night" size={17} numberOfLines={1}>
              {t('kundli.show')}
            </AppText>
            {!submitting && <Ionicons name="arrow-forward" size={19} color={colors.night} />}
          </Pressable>
        </View>
      }
    >
      <MatchingCard />

      {signedIn && (
        <View style={styles.saved}>
          <View style={styles.savedHead}>
            <AppText
              variant="caption"
              weight="bold"
              color="goldDeep"
              style={[styles.eyebrow, styles.flex]}
            >
              {saved.length > 0 ? t('kundliForm.quickPick').toUpperCase() : ''}
            </AppText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('kundli.savedTitle')}
              onPress={() => router.push('/kundli/saved')}
              hitSlop={6}
              style={({ pressed }) => [styles.savedPill, pressed && styles.pressed]}
            >
              <Ionicons name="albums-outline" size={15} color={colors.goldDeep} />
              <AppText variant="caption" weight="bold" color="goldDeep">
                {saved.length > 0
                  ? t('kundliForm.savedCount', { count: saved.length })
                  : t('kundli.savedShort')}
              </AppText>
            </Pressable>
          </View>
          {saved.length > 0 && (
            <View style={styles.quickLine}>
              <QuickAvatar
                label={t('kundliForm.new')}
                selected={false}
                onPress={() => pickProfile(null)}
                isNew
              />
              <View style={styles.quickDivider} />
              <View style={styles.quickScrollWrap}>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={styles.quickScroll}
                  contentContainerStyle={styles.quickRow}
                >
                  {saved.map((p) => (
                    <QuickAvatar
                      key={p.id}
                      label={p.name.trim().split(/\s+/)[0] ?? p.name}
                      selected={selectedId === p.id}
                      onPress={() => pickProfile(p)}
                    />
                  ))}
                </ScrollView>
                <EdgeFade side="left" />
                <EdgeFade side="right" />
              </View>
            </View>
          )}
        </View>
      )}

      <View style={styles.progressRow}>
        <View
          style={styles.track}
          accessibilityRole="progressbar"
          accessibilityValue={{ min: 0, max: total, now: filled }}
        >
          <View style={[styles.fill, { width: `${(filled / total) * 100}%` }]} />
        </View>
        <AppText variant="caption" weight="bold" color="inkMuted">
          {t('kundliForm.progress', { filled, total })}
        </AppText>
      </View>

      <View style={styles.card}>
        {/* Full name */}
        <Controller
          control={control}
          name="name"
          render={({ field, fieldState }) => (
            <View style={styles.field}>
              <FieldLabel>{t('kundliForm.fullName')}</FieldLabel>
              <NameInput
                compact
                label={t('kundliForm.fullName')}
                value={field.value}
                onChangeText={field.onChange}
                onBlur={field.onBlur}
                placeholder={t('kundliForm.namePlaceholder')}
                error={fieldState.error !== undefined}
              />
              <FieldError message={fieldError(fieldState.error)} />
            </View>
          )}
        />

        {/* Gender */}
        <Controller
          control={control}
          name="gender"
          render={({ field }) => (
            <View style={styles.field}>
              <FieldLabel>{t('birthProfile.gender')}</FieldLabel>
              <View style={styles.segment} accessibilityRole="radiogroup">
                {GENDERS.map((g) => {
                  const selected = field.value === g;
                  return (
                    <Pressable
                      key={g}
                      accessibilityRole="radio"
                      accessibilityState={{ selected }}
                      onPress={() => field.onChange(g)}
                      style={({ pressed }) => [
                        styles.genderPill,
                        selected && styles.genderSelected,
                        pressed && !selected && styles.pressed,
                      ]}
                    >
                      <Ionicons
                        name={GENDER_ICONS[g]}
                        size={16}
                        color={selected ? colors.gold : colors.ink}
                      />
                      <AppText weight="bold" color={selected ? 'gold' : 'ink'} numberOfLines={1}>
                        {t(`profile.genders.${g}`)}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          )}
        />

        {/* Date and time of birth */}
        <View style={styles.field}>
          <View style={styles.twoCol}>
            <View style={styles.col}>
              <FieldLabel>{t('kundliForm.date')}</FieldLabel>
              <PickerBox
                compact
                icon="calendar-outline"
                accessibilityLabel={t('kundliForm.date')}
                value={
                  values.birthDate ? formatShortDate(values.birthDate, i18n.language) : undefined
                }
                placeholder={t('birthProfile.selectDate')}
                error={errors.birthDate !== undefined}
                onPress={() => setSheet('date')}
              />
            </View>
            <View style={styles.col}>
              <FieldLabel>{t('kundliForm.time')}</FieldLabel>
              <PickerBox
                compact
                icon="time-outline"
                accessibilityLabel={t('kundliForm.time')}
                value={
                  timeUnknown
                    ? t('matching.timeNotKnown')
                    : values.birthTime
                      ? formatDisplayTime(values.birthTime, i18n.language)
                      : undefined
                }
                placeholder={t('birthProfile.selectTime')}
                disabled={timeUnknown}
                error={errors.birthTime !== undefined}
                onPress={() => setSheet('time')}
              />
            </View>
          </View>
          <FieldError message={fieldError(errors.birthDate) ?? fieldError(errors.birthTime)} />
        </View>

        {/* Place of birth */}
        <View style={styles.field}>
          <FieldLabel>{t('kundliForm.place')}</FieldLabel>
          <PlaceBox
            compact
            label={t('kundliForm.place')}
            place={place}
            onPress={() => setSheet('place')}
            error={errors.place !== undefined}
          />
          <FieldError message={fieldError(errors.place)} />
        </View>

        {/* Birth time not known + Save, side by side */}
        <View style={styles.toggles}>
          <Controller
            control={control}
            name="timeUnknown"
            render={({ field }) => (
              <ToggleRow
                compact
                label={t('kundliForm.timeUnknown')}
                value={field.value}
                onChange={(value) => {
                  field.onChange(value);
                  if (value) setValue('birthTime', null, { shouldValidate: true });
                }}
              />
            )}
          />
          {signedIn && (
            <Controller
              control={control}
              name="save"
              render={({ field }) => (
                <ToggleRow
                  compact
                  label={
                    atLimit
                      ? t('kundli.saveLimit', { max: MAX_BIRTH_PROFILES })
                      : t('kundliForm.save')
                  }
                  value={field.value && !atLimit}
                  onChange={field.onChange}
                  disabled={atLimit}
                />
              )}
            />
          )}
        </View>
        {!signedIn && (
          <AppText variant="caption" color="inkMuted">
            {t('guest.kundliNotSaved')}
          </AppText>
        )}
      </View>

      {/* Sheets mount only while open, so each starts from the current value. */}
      {sheet === 'place' && (
        <PlaceSearchModal
          visible
          onClose={() => setSheet(null)}
          onSelect={(p) => {
            setValue('place', p, { shouldValidate: true });
            setSheet(null);
          }}
        />
      )}
      {sheet === 'date' && (
        <DateSheet
          visible
          value={values.birthDate ?? null}
          onClose={() => setSheet(null)}
          onSave={(date) => {
            setValue('birthDate', date, { shouldValidate: true });
            setSheet(null);
          }}
        />
      )}
      {sheet === 'time' && (
        <TimeSheet
          visible
          value={values.birthTime ?? null}
          onClose={() => setSheet(null)}
          onSave={(time) => {
            setValue('birthTime', time, { shouldValidate: true });
            setSheet(null);
          }}
        />
      )}
    </Screen>
  );
}

/** Entry to Kundli Matching, so the tool is reachable from here and not only from the tab bar. */
function MatchingCard() {
  const { t } = useTranslation();
  return (
    <View style={styles.matchCard}>
      <Gradient colors={['#3A2B5E', colors.nightBar]} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${t('kundliForm.matchCardTitle')}. ${t('kundliForm.matchCardCta')}`}
        onPress={() => router.push('/matching')}
        style={({ pressed }) => [styles.matchMain, pressed && styles.pressed]}
      >
        <View style={styles.matchIcon}>
          <Ionicons name="heart" size={22} color="#E59AB5" />
        </View>
        <View style={styles.flex}>
          <AppText variant="caption" weight="bold" style={styles.matchEyebrow}>
            {t('kundliForm.matchCardEyebrow').toUpperCase()}
          </AppText>
          <SerifText size={18} color="ivory">
            {t('kundliForm.matchCardTitle')}
          </SerifText>
          <AppText variant="caption" color="lavender">
            {t('kundliForm.matchCardBody')}
          </AppText>
        </View>
        <View style={styles.matchGo}>
          <Ionicons name="arrow-forward" size={18} color={colors.night} />
        </View>
      </Pressable>
    </View>
  );
}

/** Round initial (or "+") in the quick-pick row. */
function QuickAvatar({
  label,
  selected,
  onPress,
  isNew,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  isNew?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [styles.quickItem, pressed && styles.pressed]}
    >
      <View style={[styles.avatar, isNew && styles.avatarNew, selected && styles.avatarSelected]}>
        {isNew ? (
          <Ionicons name="add" size={20} color={colors.goldDeep} />
        ) : (
          <SerifText size={16} color={selected ? 'gold' : 'ivory'}>
            {label.charAt(0).toUpperCase()}
          </SerifText>
        )}
      </View>
      <AppText
        variant="caption"
        weight={selected ? 'bold' : 'regular'}
        color={selected ? 'ink' : 'inkMuted'}
        numberOfLines={1}
        style={styles.quickLabel}
      >
        {label}
      </AppText>
    </Pressable>
  );
}

/** Soft ivory fade so scrolling avatars dissolve at the edge instead of being cut off. */
function EdgeFade({ side }: { side: 'left' | 'right' }) {
  const id = `fade-${side}`;
  return (
    <View pointerEvents="none" style={[styles.fade, side === 'left' ? { left: 0 } : { right: 0 }]}>
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor={colors.ivory} stopOpacity={side === 'left' ? 1 : 0} />
            <Stop offset="1" stopColor={colors.ivory} stopOpacity={side === 'left' ? 0 : 1} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  matchCard: {
    borderRadius: 24,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(214,174,104,0.28)',
  },
  matchMain: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  matchIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(229,154,181,0.16)',
  },
  matchEyebrow: { letterSpacing: 1, color: '#F0B4C9' },
  matchGo: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.gold,
  },
  flex: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.75 },
  savedPill: {
    height: 38,
    paddingHorizontal: 14,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: colors.goldDeep,
    backgroundColor: colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  saved: { gap: 4 },
  savedHead: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 4 },
  eyebrow: { letterSpacing: 1 },
  quickLine: { flexDirection: 'row', gap: 14 },
  quickScroll: { flex: 1 },
  quickDivider: {
    width: StyleSheet.hairlineWidth,
    alignSelf: 'stretch',
    marginBottom: 16,
    backgroundColor: colors.borderStrong,
  },
  quickScrollWrap: { flex: 1 },
  fade: { position: 'absolute', top: 0, bottom: 0, width: 16 },
  quickRow: { gap: 8, paddingHorizontal: 8 },
  quickItem: { alignItems: 'center', gap: 2, width: 60 },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: 'rgba(201,198,227,0.35)',
    backgroundColor: colors.nightRaised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarNew: {
    backgroundColor: 'transparent',
    borderStyle: 'dashed',
    borderColor: 'rgba(214,174,104,0.7)',
  },
  avatarSelected: {
    borderWidth: 2,
    borderColor: colors.gold,
    backgroundColor: colors.night,
    boxShadow: '0 0 12px rgba(214,174,104,0.35)',
  },
  quickLabel: { maxWidth: 60, fontSize: 11 },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 4 },
  track: { flex: 1, height: 6, borderRadius: 3, backgroundColor: '#ECE5D6', overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3, backgroundColor: '#E8A852' },
  card: {
    gap: 10,
    padding: 12,
    borderRadius: 20,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.hairline,
    boxShadow: '0 10px 30px rgba(16,21,43,0.06)',
  },
  field: { gap: 4 },
  segment: { flexDirection: 'row', gap: 8 },
  genderPill: {
    flex: 1,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 6,
  },
  genderSelected: { backgroundColor: colors.night, borderColor: colors.night },
  twoCol: { flexDirection: 'row', gap: 10 },
  col: { flex: 1, gap: 4, minWidth: 0 },
  toggles: { flexDirection: 'row', gap: 8 },
  screenContent: { padding: 12, gap: 8, paddingTop: 8 + NAVY_HEADER_RADIUS },
  screenFooter: { paddingHorizontal: 16, paddingVertical: 8 },
  footer: { gap: 8 },
  cta: {
    height: 50,
    borderRadius: 16,
    backgroundColor: colors.gold,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    boxShadow: '0 10px 22px rgba(214,174,104,0.35)',
  },
});
