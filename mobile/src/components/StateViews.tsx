import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { colors, spacing } from '@/theme';

export function LoadingState({ label }: { label?: string }) {
  const { t } = useTranslation();
  return (
    <View style={styles.center} accessibilityLabel={label ?? t('common.loading')}>
      <ActivityIndicator size="large" color={colors.primary} />
      {label !== undefined && <AppText color="textMuted">{label}</AppText>}
    </View>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const { t } = useTranslation();
  return (
    <View style={styles.center}>
      <Ionicons name="alert-circle-outline" size={40} color={colors.error} />
      <AppText align="center">{message}</AppText>
      {onRetry && (
        <Button title={t('common.retry')} variant="secondary" fullWidth={false} onPress={onRetry} />
      )}
    </View>
  );
}

interface EmptyStateProps {
  icon?: ComponentProps<typeof Ionicons>['name'];
  title: string;
  body?: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({
  icon = 'sparkles-outline',
  title,
  body,
  actionLabel,
  onAction,
}: EmptyStateProps) {
  return (
    <View style={styles.center}>
      <Ionicons name={icon} size={44} color={colors.accent} />
      <AppText variant="heading" align="center">
        {title}
      </AppText>
      {body !== undefined && (
        <AppText color="textMuted" align="center">
          {body}
        </AppText>
      )}
      {actionLabel !== undefined && onAction && (
        <Button title={actionLabel} fullWidth={false} onPress={onAction} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    padding: spacing.xl,
  },
});
