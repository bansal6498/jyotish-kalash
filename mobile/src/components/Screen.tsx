import type { ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';
import { OfflineBanner } from '@/components/OfflineBanner';
import { useInTabs } from '@/components/TabStack';
import { colors, spacing } from '@/theme';

interface ScreenProps {
  children: ReactNode;
  header?: ReactNode;
  /** Wrap content in a ScrollView (default true). Use false for screens that render a FlatList. */
  scroll?: boolean;
  /** Sticky area under the content, e.g. a Save button. */
  footer?: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
  edges?: Edge[];
}

export function Screen({
  children,
  header,
  scroll = true,
  footer,
  refreshing,
  onRefresh,
  edges: edgesProp,
}: ScreenProps) {
  // Under the tab bar the bottom inset is already taken care of.
  const inTabs = useInTabs();
  const edges = edgesProp ?? (inTabs ? ['top'] : ['top', 'bottom']);
  return (
    <SafeAreaView style={styles.safe} edges={edges}>
      {header}
      <OfflineBanner />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {scroll ? (
          <ScrollView
            style={styles.flex}
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
            refreshControl={
              onRefresh ? (
                <RefreshControl
                  refreshing={refreshing ?? false}
                  onRefresh={onRefresh}
                  colors={[colors.primary]}
                />
              ) : undefined
            }
          >
            {children}
          </ScrollView>
        ) : (
          <View style={styles.flex}>{children}</View>
        )}
        {footer !== undefined && <View style={styles.footer}>{footer}</View>}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  content: { padding: spacing.lg, gap: spacing.lg, flexGrow: 1 },
  footer: {
    padding: spacing.lg,
    gap: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    backgroundColor: colors.background,
  },
});
