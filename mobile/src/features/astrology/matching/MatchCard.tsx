import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { ScoreRing } from '@/features/astrology/ScoreRing';
import { Tag, verdictColor, verdictTone } from '@/features/astrology/matching/parts';
import type { MatchListItem } from '@/features/astrology/types';
import { SerifText } from '@/features/home/ui';
import { formatShortDate } from '@/lib/dates';
import { colors } from '@/theme';

const MAX_GUNAS = 36;

/** One saved match: score ring, names, verdict and date, with favourite / edit / delete below. */
export function MatchCard({
  item,
  favourite,
  deleting,
  onOpen,
  onToggleFavourite,
  onEdit,
  onDelete,
}: {
  item: MatchListItem;
  favourite: boolean;
  deleting: boolean;
  onOpen: () => void;
  onToggleFavourite: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { t, i18n } = useTranslation();
  const names = t('matching.listItem', { boy: item.boyName, girl: item.girlName });
  const score = t('matching.score', { total: item.total, max: MAX_GUNAS });
  const verdict = t(`matching.verdict.${item.verdict}`);
  const date = formatShortDate(item.createdAt.slice(0, 10), i18n.language);

  return (
    <View style={[styles.card, favourite && styles.cardFavourite]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${names}, ${score}, ${verdict}, ${date}`}
        onPress={onOpen}
        style={({ pressed }) => [styles.body, pressed && styles.pressed]}
      >
        <ScoreRing
          total={item.total}
          max={MAX_GUNAS}
          label={score}
          size={64}
          stroke={6}
          color={verdictColor(item.verdict)}
          trackColor={colors.surfaceMuted}
        >
          <AppText size={16} weight="bold">
            {String(item.total)}
          </AppText>
        </ScoreRing>

        <View style={styles.info}>
          {/* Boy on one line, girl on the next, so a long name never orphans a letter. */}
          <View>
            <SerifText size={19} numberOfLines={1}>
              {`${item.boyName} &`}
            </SerifText>
            <SerifText size={19} numberOfLines={1}>
              {item.girlName}
            </SerifText>
          </View>
          <View style={styles.metaRow}>
            <Tag tone={verdictTone[item.verdict]} text={verdict} />
            <AppText size={13.5} weight="medium" color="inkMuted" numberOfLines={1}>
              {score}
            </AppText>
          </View>
          <View style={styles.metaRow}>
            <Ionicons name="calendar-outline" size={14} color={colors.goldText} />
            <AppText size={12.5} color="inkMuted" numberOfLines={1}>
              {date}
            </AppText>
          </View>
        </View>

        <Ionicons name="chevron-forward" size={20} color={colors.antiqueGold} />
      </Pressable>

      <View style={styles.actions}>
        <Action
          icon={favourite ? 'heart' : 'heart-outline'}
          color={favourite ? colors.saffron : colors.goldText}
          text={t('matching.favourite')}
          label={t(favourite ? 'matching.unfavouriteNamed' : 'matching.favouriteNamed', { names })}
          selected={favourite}
          onPress={onToggleFavourite}
        />
        <View style={styles.divider} />
        <Action
          icon="create-outline"
          color={colors.ink}
          text={t('common.edit')}
          label={t('matching.editNamed', { names })}
          onPress={onEdit}
        />
        <View style={styles.divider} />
        <Action
          icon="trash-outline"
          color={colors.error}
          text={t('common.delete')}
          label={t('matching.deleteNamed', { names })}
          disabled={deleting}
          onPress={onDelete}
        />
      </View>
    </View>
  );
}

function Action({
  icon,
  color,
  text,
  label,
  selected,
  disabled,
  onPress,
}: {
  icon: ComponentProps<typeof Ionicons>['name'];
  color: string;
  text: string;
  label: string;
  selected?: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: disabled === true, selected: selected === true }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.action, (pressed || disabled) && styles.pressed]}
    >
      <Ionicons name={icon} size={18} color={color} />
      <AppText size={13} weight="medium" style={{ color }} numberOfLines={1}>
        {text}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    overflow: 'hidden',
  },
  cardFavourite: { borderColor: '#E8DCC2' },
  body: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16 },
  info: { flex: 1, minWidth: 0, gap: 6 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pressed: { opacity: 0.6 },
  actions: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: colors.rowDivider,
    backgroundColor: colors.rowStripe,
  },
  action: {
    flex: 1,
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 6,
  },
  divider: { width: 1, marginVertical: 10, backgroundColor: colors.rowDivider },
});
