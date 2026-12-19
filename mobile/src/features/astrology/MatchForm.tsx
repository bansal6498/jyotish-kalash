import { Ionicons } from '@expo/vector-icons';
import { zodResolver } from '@hookform/resolvers/zod';
import { useState, type ComponentProps, type ReactNode } from 'react';
import {
  Controller,
  useForm,
  useWatch,
  type Control,
  type DeepPartial,
  type FieldErrors,
  type UseFormSetValue,
} from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { useFieldError } from '@/components/formErrors';
import { NAVY_HEADER_RADIUS } from '@/components/NavyHeader';
import { Screen } from '@/components/Screen';
import { showToast } from '@/components/Toast';
import { useIsOnline } from '@/components/useIsOnline';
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
import { Initial } from '@/features/astrology/matching/parts';
import {
  matchFormSchema,
  profilesFor,
  toParty,
  type MatchFormValues,
  type PartyValues,
} from '@/features/astrology/matchingSchema';
import type { MatchRequest } from '@/features/astrology/types';
import {
  MAX_BIRTH_PROFILES,
  useSaveBirthProfile,
  type BirthProfile,
} from '@/features/birth-profiles/api';
import { findSameBirth } from '@/features/birth-profiles/sameBirth';
import { useSignedIn } from '@/stores/session';
import { SerifText } from '@/features/home/ui';
import { formatDisplayTime, formatShortDate } from '@/lib/dates';
import { ApiError } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { colors } from '@/theme';

type Who = 'boy' | 'girl';
type Sheet = { who: Who; kind: 'place' | 'date' | 'time' } | null;

const WHO_ICON: Record<Who, ComponentProps<typeof Ionicons>['name']> = {
  boy: 'male-outline',
  girl: 'female-outline',
};

interface MatchFormProps {
  /** A NavyHeader; the form draws under it like the Kundli form. */
  header: ReactNode;
  profiles: BirthProfile[];
  defaultValues: MatchFormValues;
  submitLabel: string;
  /** Sends the request; on success the caller navigates away. */
  onSubmit: (request: MatchRequest) => Promise<unknown>;
}

/** How many of a side's four details (name, place, date, time) are in; a picked profile has all. */
function partyFilled(v: DeepPartial<PartyValues> | undefined): number {
  if (v === undefined) return 0;
  if (v.mode === 'saved') return v.profileId ? 4 : 0;
  return [
    (v.name ?? '').trim().length > 0,
    v.place != null,
    v.birthDate != null,
    v.timeUnknown === true || v.birthTime != null,
  ].filter(Boolean).length;
}

/** Boy and girl birth details (a saved profile or typed in), for a new match or an edit. */
export function MatchForm({
  header,
  profiles,
  defaultValues,
  submitLabel,
  onSubmit,
}: MatchFormProps) {
  const { t } = useTranslation();
  const online = useIsOnline();
  const signedIn = useSignedIn();
  const saveProfile = useSaveBirthProfile(undefined);
  const { control, handleSubmit, setValue, formState } = useForm<MatchFormValues>({
    resolver: zodResolver(matchFormSchema),
    defaultValues,
  });
  const values = useWatch({ control });
  const [sheet, setSheet] = useState<Sheet>(null);

  // One side open at a time, so a whole match is two short steps instead of one long scroll.
  const [open, setOpen] = useState<Who | null>(() =>
    partyFilled(defaultValues.boy) < 4
      ? 'boy'
      : partyFilled(defaultValues.girl) < 4
        ? 'girl'
        : null,
  );
  const toggle = (who: Who) => setOpen((cur) => (cur === who ? null : who));
  const submitting = formState.isSubmitting;

  /** Saves each typed-in side whose switch is on as a birth profile, skipping ones already saved. */
  const saveNewProfiles = async (form: MatchFormValues) => {
    let known = [...profiles];
    for (const [who, gender] of [
      ['boy', 'male'],
      ['girl', 'female'],
    ] as const) {
      const party = form[who];
      if (party.mode !== 'new' || !party.save || known.length >= MAX_BIRTH_PROFILES) continue;
      const request = toParty(party, gender);
      if (!('details' in request)) continue;
      const { details } = request;
      if (findSameBirth(known, details)) continue;
      try {
        const created = await saveProfile.mutateAsync({
          ...details,
          isPrimary: known.length === 0,
        });
        known = [...known, created];
      } catch (error) {
        if (!(error instanceof ApiError && error.code === 'birth_profile.duplicate'))
          showToast(errorMessage(error, t), 'error');
      }
    }
  };

  const submit = handleSubmit(
    async (form) => {
      try {
        // Profiles are saved alongside the calculation; a failed save never blocks the match.
        const saving = signedIn ? saveNewProfiles(form) : Promise.resolve();
        await onSubmit({ boy: toParty(form.boy, 'male'), girl: toParty(form.girl, 'female') });
        await saving;
      } catch (error) {
        showToast(errorMessage(error, t), 'error');
      }
    },
    // A problem on a collapsed side would be invisible, so open the first side that has one.
    (invalid) => setOpen(invalid.boy ? 'boy' : 'girl'),
  );

  const current = sheet ? values[sheet.who] : undefined;

  return (
    <Screen
      headerOverlap={NAVY_HEADER_RADIUS}
      edges={[]}
      header={header}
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
              {submitting ? t('matching.matching') : submitLabel}
            </AppText>
            {!submitting && <Ionicons name="heart-outline" size={19} color={colors.night} />}
          </Pressable>
        </View>
      }
    >
      <PartyCard
        who="boy"
        open={open === 'boy'}
        onToggle={() => toggle('boy')}
        onPicked={() => partyFilled(values.girl) < 4 && setOpen('girl')}
        control={control}
        setValue={setValue}
        errors={formState.errors}
        profiles={profiles}
        onOpen={(kind) => setSheet({ who: 'boy', kind })}
      />

      <View style={styles.joiner} accessible={false}>
        <View style={styles.joinerLine} />
        <View style={styles.joinerBadge}>
          <Ionicons name="heart" size={16} color={colors.gold} />
        </View>
        <View style={styles.joinerLine} />
      </View>

      <PartyCard
        who="girl"
        open={open === 'girl'}
        onToggle={() => toggle('girl')}
        onPicked={() => undefined}
        control={control}
        setValue={setValue}
        errors={formState.errors}
        profiles={profiles}
        onOpen={(kind) => setSheet({ who: 'girl', kind })}
      />

      {/* Sheets mount only while open, so each starts from the current value. */}
      {sheet?.kind === 'place' && (
        <PlaceSearchModal
          visible
          onClose={() => setSheet(null)}
          onSelect={(p) => {
            setValue(`${sheet.who}.place`, p, { shouldValidate: true });
            setSheet(null);
          }}
        />
      )}
      {sheet?.kind === 'date' && (
        <DateSheet
          visible
          value={current?.birthDate ?? null}
          onClose={() => setSheet(null)}
          onSave={(date) => {
            setValue(`${sheet.who}.birthDate`, date, { shouldValidate: true });
            setSheet(null);
          }}
        />
      )}
      {sheet?.kind === 'time' && (
        <TimeSheet
          visible
          value={current?.birthTime ?? null}
          onClose={() => setSheet(null)}
          onSave={(time) => {
            setValue(`${sheet.who}.birthTime`, time, { shouldValidate: true });
            setSheet(null);
          }}
        />
      )}
    </Screen>
  );
}

/** One side of the match in a white card: saved-profile picker or the Kundli-style fields. */
function PartyCard({
  who,
  open,
  onToggle,
  onPicked,
  control,
  setValue,
  errors,
  profiles,
  onOpen,
}: {
  who: Who;
  open: boolean;
  onToggle: () => void;
  /** A saved profile was chosen: the caller may move on to the other side. */
  onPicked: () => void;
  control: Control<MatchFormValues>;
  setValue: UseFormSetValue<MatchFormValues>;
  errors: FieldErrors<MatchFormValues>;
  profiles: BirthProfile[];
  onOpen: (kind: 'place' | 'date' | 'time') => void;
}) {
  const { t, i18n } = useTranslation();
  const fieldError = useFieldError();
  const saved = profilesFor(who, profiles);
  const party = useWatch({ control, name: who });
  const partyErrors = errors[who];
  const whoLabel = t(`matching.${who}`);
  const done = partyFilled(party) === 4;
  const timeUnknown = party.timeUnknown;
  const picked = party.mode === 'saved' ? saved.find((p) => p.id === party.profileId) : undefined;
  const signedIn = useSignedIn();
  const atLimit = profiles.length >= MAX_BIRTH_PROFILES;
  // What the collapsed header shows: who is in it, or a nudge to fill it.
  const summary = (() => {
    if (picked) {
      return [picked.name, formatShortDate(picked.birthDate, i18n.language)].join(' · ');
    }
    if (party.mode === 'saved') return t('matching.source', { who: whoLabel });
    const parts = [
      (party.name ?? '').trim(),
      party.birthDate ? formatShortDate(party.birthDate, i18n.language) : '',
      (party.place?.placeName ?? '').split(',')[0]?.trim() ?? '',
    ].filter((x) => x.length > 0);
    return parts.length > 0 ? parts.join(' · ') : t('matching.source', { who: whoLabel });
  })();

  return (
    <View style={styles.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${whoLabel}. ${summary}`}
        onPress={() => {
          // Opening a side lands on empty typed-in details; the saved profile stays one tap away.
          if (!open && party.mode === 'saved') {
            setValue(`${who}.name`, '');
            setValue(`${who}.birthDate`, null);
            setValue(`${who}.birthTime`, null);
            setValue(`${who}.timeUnknown`, false);
            setValue(`${who}.place`, null);
            setValue(`${who}.mode`, 'new');
          }
          onToggle();
        }}
        style={({ pressed }) => [styles.cardHead, pressed && styles.pressed]}
      >
        <View style={styles.whoIcon}>
          <Ionicons name={WHO_ICON[who]} size={18} color={colors.goldDeep} />
        </View>
        <View style={styles.flex}>
          <SerifText size={20} accessibilityRole="header">
            {whoLabel}
          </SerifText>
          <AppText variant="caption" color="inkMuted" numberOfLines={1}>
            {open ? t('matching.source', { who: whoLabel }) : summary}
          </AppText>
        </View>
        {done && (
          <View style={styles.doneBadge}>
            <Ionicons name="checkmark" size={16} color="#2E8B6A" />
          </View>
        )}
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={20} color={colors.inkMuted} />
      </Pressable>

      {open && (
        <>
          {saved.length > 0 && (
            <Controller
              control={control}
              name={`${who}.mode`}
              render={({ field }) => (
                <View style={styles.segment} accessibilityRole="radiogroup">
                  {(
                    [
                      ['saved', 'people-outline', t('matching.useSaved')],
                      ['new', 'create-outline', t('matching.enterNew')],
                    ] as const
                  ).map(([mode, icon, label]) => {
                    const selected = field.value === mode;
                    return (
                      <Pressable
                        key={mode}
                        accessibilityRole="radio"
                        accessibilityState={{ selected }}
                        onPress={() => field.onChange(mode)}
                        style={({ pressed }) => [
                          styles.segmentPill,
                          selected && styles.segmentSelected,
                          pressed && !selected && styles.pressed,
                        ]}
                      >
                        <Ionicons
                          name={icon}
                          size={16}
                          color={selected ? colors.gold : colors.ink}
                        />
                        <AppText weight="bold" color={selected ? 'gold' : 'ink'} numberOfLines={1}>
                          {label}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </View>
              )}
            />
          )}

          {party.mode === 'saved' ? (
            <Controller
              control={control}
              name={`${who}.profileId`}
              render={({ field, fieldState }) => (
                <View style={styles.field}>
                  <FieldLabel>{t('matching.chooseProfile')}</FieldLabel>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.profileRow}
                    accessibilityRole="radiogroup"
                  >
                    {saved.map((p) => {
                      const selected = field.value === p.id;
                      return (
                        <Pressable
                          key={p.id}
                          accessibilityRole="radio"
                          accessibilityLabel={p.name}
                          accessibilityState={{ selected }}
                          onPress={() => {
                            field.onChange(p.id);
                            onPicked();
                          }}
                          style={({ pressed }) => [
                            styles.profileChip,
                            selected && styles.profileSelected,
                            pressed && !selected && styles.pressed,
                          ]}
                        >
                          <Initial name={p.name} size={30} dark={selected} />
                          <AppText
                            weight="bold"
                            color={selected ? 'gold' : 'ink'}
                            numberOfLines={1}
                            style={styles.profileName}
                          >
                            {p.name}
                          </AppText>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                  <FieldError message={fieldError(fieldState.error)} />
                  {picked && (
                    <View style={styles.summary}>
                      <SummaryLine
                        icon="calendar-outline"
                        text={[
                          formatShortDate(picked.birthDate, i18n.language),
                          picked.timeUnknown
                            ? t('matching.timeNotKnown')
                            : formatDisplayTime(picked.birthTime ?? '', i18n.language),
                        ].join(' · ')}
                      />
                      <SummaryLine icon="location-outline" text={picked.placeName} />
                    </View>
                  )}
                </View>
              )}
            />
          ) : (
            <>
              <Controller
                control={control}
                name={`${who}.name`}
                render={({ field, fieldState }) => (
                  <View style={styles.field}>
                    <FieldLabel>{t('kundliForm.fullName')}</FieldLabel>
                    <NameInput
                      label={`${whoLabel}: ${t('kundliForm.fullName')}`}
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

              <View style={styles.field}>
                <FieldLabel>{t('kundliForm.place')}</FieldLabel>
                <PlaceBox
                  label={`${whoLabel}: ${t('kundliForm.place')}`}
                  place={party.place}
                  onPress={() => onOpen('place')}
                  error={partyErrors?.place !== undefined}
                />
                <FieldError message={fieldError(partyErrors?.place)} />
              </View>

              <View style={styles.field}>
                <View style={styles.twoCol}>
                  <View style={styles.col}>
                    <FieldLabel>{t('kundliForm.date')}</FieldLabel>
                    <PickerBox
                      icon="calendar-outline"
                      accessibilityLabel={`${whoLabel}: ${t('kundliForm.date')}`}
                      value={
                        party.birthDate
                          ? formatShortDate(party.birthDate, i18n.language)
                          : undefined
                      }
                      placeholder={t('birthProfile.selectDate')}
                      error={partyErrors?.birthDate !== undefined}
                      onPress={() => onOpen('date')}
                    />
                  </View>
                  <View style={styles.col}>
                    <FieldLabel>{t('kundliForm.time')}</FieldLabel>
                    <PickerBox
                      icon="time-outline"
                      accessibilityLabel={`${whoLabel}: ${t('kundliForm.time')}`}
                      value={
                        timeUnknown
                          ? t('matching.timeNotKnown')
                          : party.birthTime
                            ? formatDisplayTime(party.birthTime, i18n.language)
                            : undefined
                      }
                      placeholder={t('birthProfile.selectTime')}
                      disabled={timeUnknown}
                      error={partyErrors?.birthTime !== undefined}
                      onPress={() => onOpen('time')}
                    />
                  </View>
                </View>
                <FieldError
                  message={fieldError(partyErrors?.birthDate) ?? fieldError(partyErrors?.birthTime)}
                />
              </View>

              <Controller
                control={control}
                name={`${who}.timeUnknown`}
                render={({ field }) => (
                  <ToggleRow
                    label={t('matching.timeUnknown')}
                    value={field.value}
                    onChange={(value) => {
                      field.onChange(value);
                      if (value) setValue(`${who}.birthTime`, null, { shouldValidate: true });
                    }}
                  />
                )}
              />

              {signedIn &&
                (atLimit ? (
                  <AppText variant="caption" color="inkMuted">
                    {t('kundli.saveLimit', { max: MAX_BIRTH_PROFILES })}
                  </AppText>
                ) : (
                  <Controller
                    control={control}
                    name={`${who}.save`}
                    render={({ field }) => (
                      <ToggleRow
                        label={t('matching.saveProfile')}
                        value={field.value}
                        onChange={field.onChange}
                      />
                    )}
                  />
                ))}
            </>
          )}
        </>
      )}
    </View>
  );
}

function SummaryLine({
  icon,
  text,
}: {
  icon: ComponentProps<typeof Ionicons>['name'];
  text: string;
}) {
  return (
    <View style={styles.summaryLine}>
      <Ionicons name={icon} size={15} color={colors.goldDeep} />
      <AppText variant="caption" color="inkMuted" numberOfLines={1} style={styles.flex}>
        {text}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.75 },
  card: {
    gap: 14,
    padding: 14,
    borderRadius: 22,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.hairline,
    boxShadow: '0 10px 30px rgba(16,21,43,0.06)',
  },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  whoIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.goldWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#E3F2EA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  field: { gap: 8 },
  segment: { flexDirection: 'row', gap: 8 },
  segmentPill: {
    flex: 1,
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 6,
  },
  segmentSelected: { backgroundColor: colors.night, borderColor: colors.night },
  profileRow: { gap: 8, paddingRight: 4 },
  profileChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 48,
    paddingLeft: 8,
    paddingRight: 14,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  profileSelected: { backgroundColor: colors.night, borderColor: colors.gold },
  profileName: { maxWidth: 140 },
  summary: {
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: '#F6F2E9',
  },
  summaryLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  twoCol: { flexDirection: 'row', gap: 10 },
  col: { flex: 1, gap: 8, minWidth: 0 },
  joiner: { flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: -6 },
  joinerLine: { flex: 1, height: 1, backgroundColor: colors.hairline },
  joinerBadge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.night,
    borderWidth: 1.5,
    borderColor: colors.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footer: { gap: 8 },
  cta: {
    height: 56,
    borderRadius: 16,
    backgroundColor: colors.gold,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    boxShadow: '0 10px 22px rgba(214,174,104,0.35)',
  },
});
