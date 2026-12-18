import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { formatRupees } from '@/features/consultations/format';
import type {
  PoojaBookingListItem,
  PoojaBookingStatus,
  PoojaListItem,
} from '@/features/pooja/schemas';
import { formatDisplayDate } from '@/lib/dates';
import { WishlistHeart } from '@/features/wishlist/ui';
import { colors } from '@/theme';

const STATUS_TONES: Record<PoojaBookingStatus, { bg: string; fg: string }> = {
  pendingPayment: { bg: colors.warningSoft, fg: colors.warning },
  advancePaid: { bg: colors.warningSoft, fg: colors.warning },
  fullyPaid: { bg: colors.goldWash, fg: colors.goldDeep },
  scheduled: { bg: '#EEEAF8', fg: '#5B47A0' },
  completed: { bg: colors.successSoft, fg: colors.success },
  cancelled: { bg: colors.surfaceMuted, fg: colors.slate },
  refunded: { bg: colors.errorSoft, fg: colors.error },
  expired: { bg: colors.surfaceMuted, fg: colors.slate },
};

export function PoojaStatusPill({ status }: { status: PoojaBookingStatus }) {
  const { t } = useTranslation();
  const tone = STATUS_TONES[status];
  return (
    <View style={[styles.pill, { backgroundColor: tone.bg }]}>
      <AppText size={12} weight="bold" style={{ color: tone.fg }} numberOfLines={1}>
        {t(`pooja.status.${status}`)}
      </AppText>
    </View>
  );
}

/** Square pooja picture, or a gold diya placeholder when there is none. */
export function PoojaImage({ uri, size }: { uri: string | null; size: number }) {
  if (!uri) {
    return (
      <View style={[styles.placeholder, { width: size, height: size }]}>
        <Ionicons name="flame-outline" size={size / 3} color={colors.goldDeep} />
      </View>
    );
  }
  return (
    <Image
      source={{ uri }}
      style={[styles.image, { width: size, height: size }]}
      accessibilityIgnoresInvertColors
    />
  );
}

/** A pooja in the catalogue: picture, name, duration and starting price. */
export function PoojaCard({ pooja, onPress }: { pooja: PoojaListItem; onPress: () => void }) {
  const { t, i18n } = useTranslation();
  const hi = i18n.language === 'hi';
  const price = formatRupees(pooja.fromPricePaise, i18n.language);
  const duration = hi ? pooja.durationHi : pooja.durationEn;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <PoojaImage uri={pooja.imageUrl} size={72} />
      <View style={styles.flex}>
        <AppText weight="bold" color="ink" numberOfLines={2}>
          {hi ? pooja.nameHi : pooja.nameEn}
        </AppText>
        {duration && (
          <AppText size={13} color="inkMuted">
            {duration}
          </AppText>
        )}
        <AppText size={14} weight="bold" color="goldDeep">
          {pooja.placeCount > 1 ? t('pooja.fromPrice', { price }) : price}
        </AppText>
      </View>
      <WishlistHeart kind="pooja" itemId={pooja.id} />
      <Ionicons name="chevron-forward" size={16} color={colors.inkMuted} />
    </Pressable>
  );
}

/** A booking in "My poojas". */
export function BookingCard({
  booking,
  onPress,
}: {
  booking: PoojaBookingListItem;
  onPress: () => void;
}) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const hi = lang === 'hi';
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <PoojaImage uri={booking.imageUrl} size={56} />
      <View style={styles.flex}>
        <AppText weight="bold" color="ink" numberOfLines={1}>
          {hi ? booking.poojaNameHi : booking.poojaNameEn}
        </AppText>
        <AppText size={13} color="inkMuted" numberOfLines={1}>
          {hi ? booking.placeNameHi : booking.placeNameEn}
        </AppText>
        <AppText size={13} color="inkMuted">
          {booking.poojaDate
            ? formatDisplayDate(booking.poojaDate, lang)
            : `${booking.bookingNumber} · ${t('pooja.booking.dateToBeSet')}`}
        </AppText>
        <View style={styles.bottom}>
          <PoojaStatusPill status={booking.status} />
          {booking.balancePaise > 0 && booking.balancePaise < booking.pricePaise && (
            <AppText size={13} weight="bold" color="warning">
              {t('pooja.booking.due', { amount: formatRupees(booking.balancePaise, lang) })}
            </AppText>
          )}
        </View>
      </View>
      <Ionicons name="chevron-forward" size={16} color={colors.inkMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0, gap: 2 },
  pressed: { opacity: 0.6 },
  pill: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, alignSelf: 'flex-start' },
  placeholder: {
    borderRadius: 16,
    backgroundColor: colors.goldWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  image: { borderRadius: 16, backgroundColor: colors.surfaceMuted },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    backgroundColor: colors.surface,
  },
  bottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 4,
  },
});
