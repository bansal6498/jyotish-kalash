import { createContext, useContext, type ReactNode, type Ref } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type StyleProp,
  type ViewStyle,
  type ScrollViewInstance,
} from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';
import { OfflineBanner } from '@/components/OfflineBanner';
import { useInTabs } from '@/components/TabStack';
import { colors, spacing } from '@/theme';

const HeaderOverlapContext = createContext(0);

/**
 * How far the Screen's content sits under its header's rounded bottom (0 when it does not). A list
 * rendered inside a `scroll={false}` Screen adds this to its top padding.
 */
export function useHeaderOverlap(): number {
  return useContext(HeaderOverlapContext);
}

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
  /** The content ScrollView (when `scroll`), e.g. to scroll back to the top. */
  scrollRef?: Ref<ScrollViewInstance>;
  /**
   * Let the content scroll up under the header's bottom edge by this many dp, for headers with a
   * rounded bottom (NavyHeader): the curve then sits over the content instead of over a gap.
   * With `scroll={false}` the child list must add `useHeaderOverlap()` to its own top padding.
   */
  headerOverlap?: number;
  /**
   * Indexes of children (with `scroll`) that stick to the top while the rest scrolls, e.g. a picker.
   */
  stickyHeaderIndices?: number[];
  onScroll?: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
  /** Layout of the content ScrollView itself (its visible height). */
  onScrollLayout?: (e: LayoutChangeEvent) => void;
  /** Drawn over the top of the content (under the header's curve), e.g. pinned tabs. */
  overlay?: ReactNode;
  /** Extra style for the scroll content (e.g. tighter padding and gap for a one-screen form). */
  contentStyle?: StyleProp<ViewStyle>;
  /** Extra style for the sticky footer. */
  footerStyle?: StyleProp<ViewStyle>;
}

export function Screen({
  children,
  header,
  scroll = true,
  footer,
  refreshing,
  onRefresh,
  edges: edgesProp,
  scrollRef,
  headerOverlap = 0,
  stickyHeaderIndices,
  onScroll,
  onScrollLayout,
  overlay,
  contentStyle,
  footerStyle,
}: ScreenProps) {
  // Under the tab bar the bottom inset is already taken care of.
  const inTabs = useInTabs();
  const edges = edgesProp ?? (inTabs ? ['top'] : ['top', 'bottom']);
  return (
    <HeaderOverlapContext.Provider value={headerOverlap}>
      <SafeAreaView style={styles.safe} edges={edges}>
        <View style={headerOverlap > 0 && styles.overHeader}>
          {header}
          <OfflineBanner />
        </View>
        <KeyboardAvoidingView
          style={[styles.flex, headerOverlap > 0 && { marginTop: -headerOverlap }]}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          {scroll ? (
            <ScrollView
              ref={scrollRef}
              style={styles.flex}
              contentContainerStyle={[
                styles.content,
                headerOverlap > 0 && { paddingTop: spacing.lg + headerOverlap },
                contentStyle,
              ]}
              keyboardShouldPersistTaps="handled"
              stickyHeaderIndices={stickyHeaderIndices}
              onScroll={onScroll}
              onLayout={onScrollLayout}
              scrollEventThrottle={16}
              refreshControl={
                onRefresh ? (
                  <RefreshControl
                    refreshing={refreshing ?? false}
                    onRefresh={onRefresh}
                    colors={[colors.primary]}
                    progressViewOffset={headerOverlap}
                  />
                ) : undefined
              }
            >
              {children}
            </ScrollView>
          ) : (
            <View style={styles.flex}>{children}</View>
          )}
          {overlay != null && <View style={styles.overlay}>{overlay}</View>}
          {footer !== undefined && <View style={[styles.footer, footerStyle]}>{footer}</View>}
        </KeyboardAvoidingView>
      </SafeAreaView>
    </HeaderOverlapContext.Provider>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  overHeader: { zIndex: 1 },
  overlay: { position: 'absolute', top: 0, left: 0, right: 0 },
  content: { padding: spacing.lg, gap: spacing.lg, flexGrow: 1 },
  footer: {
    padding: spacing.lg,
    gap: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    backgroundColor: colors.background,
  },
});
