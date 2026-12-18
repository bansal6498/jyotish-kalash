import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet } from 'react-native';
import { NavyIconButton } from '@/components/NavyHeader';
import { useWishlistToggle, type WishlistKind } from '@/features/wishlist/api';
import { colors } from '@/theme';

/** Heart that saves or removes an item; sits on a card. Filled when saved. */
export function WishlistHeart({ kind, itemId }: { kind: WishlistKind; itemId: string }) {
  const { t } = useTranslation();
  const { isSaved, toggle } = useWishlistToggle();
  const saved = isSaved(kind, itemId);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={saved ? t('wishlist.remove') : t('wishlist.add')}
      accessibilityState={{ selected: saved }}
      onPress={() => toggle(kind, itemId)}
      hitSlop={8}
      style={({ pressed }) => [styles.heart, pressed && styles.pressed]}
    >
      <Ionicons
        name={saved ? 'heart' : 'heart-outline'}
        size={18}
        color={saved ? colors.error : colors.inkMuted}
      />
    </Pressable>
  );
}

/** The same heart as a round button for navy headers. */
export function WishlistHeaderButton({ kind, itemId }: { kind: WishlistKind; itemId: string }) {
  const { t } = useTranslation();
  const { isSaved, toggle } = useWishlistToggle();
  const saved = isSaved(kind, itemId);
  return (
    <NavyIconButton
      icon={saved ? 'heart' : 'heart-outline'}
      tone={saved ? 'rose' : 'gold'}
      label={saved ? t('wishlist.remove') : t('wishlist.add')}
      onPress={() => toggle(kind, itemId)}
    />
  );
}

const styles = StyleSheet.create({
  heart: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  pressed: { opacity: 0.6 },
});
