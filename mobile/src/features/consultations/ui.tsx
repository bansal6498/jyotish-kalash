import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import type {
  Booking,
  BookingStatus,
  ConsultationCatalog,
  ConsultationMode,
  SlotDay,
} from '@/features/consultations/api';
import {
  countdownTo,
  formatDateTime,
  formatDayShort,
  formatRupees,
  formatSlotTime,
  isLive,
} from '@/features/consultations/format';
import { Gradient, SerifText } from '@/features/home/ui';
import { colors, touchTarget } from '@/theme';

const STATUS_TONES: Record<BookingStatus, { bg: string; fg: string }> = {
  pendingPayment: { bg: colors.warningSoft, fg: colors.warning },
  confirmed: { bg: colors.successSoft, fg: colors.success },
  completed: { bg: colors.goldWash, fg: colors.goldDeep },
  cancelled: { bg: colors.errorSoft, fg: colors.error },
  noShow: { bg: colors.surfaceMuted, fg: colors.slate },
  expired: { bg: colors.surfaceMuted, fg: colors.slate },
};

export function StatusPill({ status }: { status: BookingStatus }) {
  const { t } = useTranslation();
  const tone = STATUS_TONES[status];
  return (
    <View style={[styles.pill, { backgroundColor: tone.bg }]}>
      <AppText size={12} weight="bold" style={{ color: tone.fg }} numberOfLines={1}>
        {t(`consult.status.${status}`)}
      </AppText>
    </View>
  );
}

export function ModeIcon({
  mode,
  color = colors.goldDeep,
}: {
  mode: ConsultationMode;
  color?: string;
}) {
  return <Ionicons name={mode === 'video' ? 'videocam' : 'call'} size={16} color={color} />;
}

/** Navy hero card with the astrologer's photo, name, bio and languages. */
export function AstrologerCard({
  astrologer,
}: {
  astrologer: NonNullable<ConsultationCatalog['astrologer']>;
}) {
  const { t, i18n } = useTranslation();
  const hi = i18n.language === 'hi';
  const bio = (hi ? astrologer.bioHi : astrologer.bioEn) ?? astrologer.bioEn;
  return (
    <View style={styles.hero}>
      <Gradient colors={[colors.indigo, colors.navy]} />
      <View style={styles.heroTop}>
        <View style={styles.photoRing}>
          {astrologer.photoUrl ? (
            <Image
              source={{ uri: astrologer.photoUrl }}
              style={styles.photo}
              accessibilityIgnoresInvertColors
            />
          ) : (
            <Ionicons name="person" size={30} color={colors.gold} />
          )}
        </View>
        <View style={styles.flex}>
          <AppText size={12} weight="bold" color="gold">
            {t('consult.yourAstrologer')}
          </AppText>
          <SerifText size={21} color="ivory" accessibilityRole="header">
            {hi ? astrologer.displayNameHi : astrologer.displayNameEn}
          </SerifText>
        </View>
      </View>
      {bio ? (
        <AppText size={14} color="lavender">
          {bio}
        </AppText>
      ) : null}
      {astrologer.languages.length > 0 && (
        <View style={styles.langRow}>
          <Ionicons name="language-outline" size={15} color={colors.gold} />
          <AppText size={13} color="lavender">
            {t('consult.speaks', {
              languages: [...new Set(astrologer.languages)]
                .map((code) => t(`consult.lang.${code}`, { defaultValue: code }))
                .join(', '),
            })}
          </AppText>
        </View>
      )}
    </View>
  );
}

/** Day chips on top, that day's free times below. */
export function SlotPicker({
  days,
  value,
  onChange,
}: {
  days: SlotDay[];
  value: string | null;
  onChange: (startAt: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const open = days.filter((d) => d.slots.length > 0);
  const [picked, setPicked] = useState<string | null>(null);
  const day =
    open.find((d) => d.date === picked) ??
    open.find((d) => d.slots.some((s) => s.startAt === value)) ??
    open[0];

  if (!day) {
    return (
      <View style={styles.noSlots}>
        <Ionicons name="calendar-clear-outline" size={28} color={colors.accent} />
        <AppText align="center" color="textMuted">
          {t('consult.noSlots')}
        </AppText>
      </View>
    );
  }

  return (
    <View style={styles.picker}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.dayRow}
        accessibilityRole="radiogroup"
        accessibilityLabel={t('consult.pickDate')}
      >
        {open.map((d) => {
          const selected = d.date === day.date;
          return (
            <Pressable
              key={d.date}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              onPress={() => setPicked(d.date)}
              style={[styles.dayChip, selected && styles.dayChipSelected]}
            >
              <AppText size={13} weight="bold" color={selected ? 'ivory' : 'ink'} numberOfLines={1}>
                {formatDayShort(d.date, i18n.language)}
              </AppText>
              <AppText size={11} color={selected ? 'gold' : 'inkMuted'} numberOfLines={1}>
                {t('consult.slotCount', { count: d.slots.length })}
              </AppText>
            </Pressable>
          );
        })}
      </ScrollView>
      <View
        style={styles.slotGrid}
        accessibilityRole="radiogroup"
        accessibilityLabel={t('consult.pickTime')}
      >
        {day.slots.map((s) => {
          const selected = s.startAt === value;
          return (
            <Pressable
              key={s.startAt}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              onPress={() => onChange(s.startAt)}
              style={[styles.slot, selected && styles.slotSelected]}
            >
              <AppText size={14} weight="medium" color={selected ? 'ivory' : 'ink'}>
                {formatSlotTime(s.startAt, i18n.language)}
              </AppText>
            </Pressable>
          );
        })}
      </View>
      <AppText size={12} color="inkMuted">
        {t('consult.istNote')}
      </AppText>
    </View>
  );
}

/** "Starts in 2 d 3 h" / "Starts in 45 min" / "In progress". */
export function useCountdownLabel(booking: Booking, now: number): string | null {
  const { t } = useTranslation();
  if (booking.status !== 'confirmed' && booking.status !== 'pendingPayment') return null;
  if (isLive(booking, now)) return t('consult.inProgress');
  const left = countdownTo(booking.startAt, now);
  if (!left) return null;
  if (left.days > 0) return t('consult.startsInDays', { days: left.days, hours: left.hours });
  if (left.hours > 0)
    return t('consult.startsInHours', { hours: left.hours, minutes: left.minutes });
  return t('consult.startsInMinutes', { minutes: left.minutes });
}

/** One booking in My consultations. */
export function BookingCard({
  booking,
  now,
  onPress,
}: {
  booking: Booking;
  now: number;
  onPress: () => void;
}) {
  const { i18n } = useTranslation();
  const hi = i18n.language === 'hi';
  const countdown = useCountdownLabel(booking, now);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <View style={styles.cardTop}>
        <View style={styles.modeBadge}>
          <ModeIcon mode={booking.mode} />
        </View>
        <View style={styles.flex}>
          <AppText weight="bold" color="ink" numberOfLines={1}>
            {hi ? booking.type.nameHi : booking.type.nameEn}
          </AppText>
          <AppText size={14} color="inkMuted">
            {formatDateTime(booking.startAt, i18n.language)}
          </AppText>
        </View>
        <StatusPill status={booking.status} />
      </View>
      <View style={styles.cardBottom}>
        <AppText size={13} color="goldDeep" weight="bold" style={styles.flex} numberOfLines={1}>
          {countdown ?? booking.bookingNumber}
        </AppText>
        <AppText size={13} color="inkMuted">
          {formatRupees(booking.pricePaise, i18n.language)}
        </AppText>
        <Ionicons name="chevron-forward" size={16} color={colors.inkMuted} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  pill: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999 },
  hero: {
    borderRadius: 24,
    padding: 18,
    gap: 10,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(214,174,104,0.35)',
    boxShadow: '0 10px 24px rgba(16,21,43,0.22)',
  },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  photoRing: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 1.5,
    borderColor: colors.gold,
    backgroundColor: colors.night,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  photo: { width: 64, height: 64 },
  langRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  picker: { gap: 12 },
  dayRow: { gap: 8 },
  dayChip: {
    minWidth: 84,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    backgroundColor: colors.surface,
    alignItems: 'center',
  },
  dayChipSelected: { backgroundColor: colors.night, borderColor: colors.night },
  slotGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  slot: {
    minHeight: touchTarget - 8,
    minWidth: 96,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  slotSelected: { backgroundColor: colors.night, borderColor: colors.gold },
  noSlots: { alignItems: 'center', gap: 8, paddingVertical: 20 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    padding: 14,
    gap: 10,
  },
  pressed: { opacity: 0.85 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  modeBadge: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.goldWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.rowDivider,
  },
});
