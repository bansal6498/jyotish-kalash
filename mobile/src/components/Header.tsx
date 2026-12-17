import { Ionicons } from '@expo/vector-icons';
import { useCanGoBack } from 'expo-router';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { goBack } from '@/lib/navHistory';
import { colors, spacing, touchTarget } from '@/theme';

interface HeaderProps {
  title: string;
  /** Show a back button (default: when there is somewhere to go back to). */
  back?: boolean;
  right?: ReactNode;
}

export function Header({ title, back, right }: HeaderProps) {
  const canGoBack = useCanGoBack();
  const showBack = back ?? canGoBack;
  const { t } = useTranslation();
  return (
    <View style={styles.header}>
      {showBack && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common.back')}
          hitSlop={8}
          onPress={goBack}
          style={styles.iconButton}
        >
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </Pressable>
      )}
      <AppText
        variant="heading"
        weight="bold"
        numberOfLines={1}
        style={styles.title}
        accessibilityRole="header"
      >
        {title}
      </AppText>
      {right !== undefined && <View style={styles.right}>{right}</View>}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 56,
    paddingHorizontal: spacing.sm,
    backgroundColor: colors.background,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  iconButton: {
    width: touchTarget,
    height: touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { flex: 1, paddingHorizontal: spacing.sm },
  // Keep actions at their natural width; the title truncates instead.
  right: { flexShrink: 0 },
});
