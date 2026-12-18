import type { UseQueryResult } from '@tanstack/react-query';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { AppText } from '@/components/AppText';
import { useHeaderOverlap } from '@/components/Screen';
import { ErrorState, LoadingState } from '@/components/StateViews';
import { errorMessage } from '@/lib/errors';
import { colors, spacing } from '@/theme';

/** What the list reads from a query, so a result merged from several queries also fits. */
export type ListQuery<T> = Pick<
  UseQueryResult<T[]>,
  'data' | 'isError' | 'error' | 'refetch' | 'isRefetching'
>;

interface ResourceListProps<T extends { id: string }> {
  query: ListQuery<T>;
  renderItem: (item: T) => ReactElement;
  empty: ReactElement;
  footerNote?: string | undefined;
  /** Reorders or filters the items before they are shown. */
  select?: (items: T[]) => T[];
  /** Space between items instead of a hairline (for card lists). */
  gap?: number;
  header?: ReactElement;
  contentContainerStyle?: StyleProp<ViewStyle>;
}

/** Loading / error / empty / list states for a list query; shows cached data when offline. */
export function ResourceList<T extends { id: string }>({
  query,
  renderItem,
  empty,
  footerNote,
  select,
  gap,
  header,
  contentContainerStyle,
}: ResourceListProps<T>) {
  const { t } = useTranslation();
  const overlap = useHeaderOverlap();
  const below = (state: ReactElement) =>
    overlap > 0 ? <View style={[styles.state, { paddingTop: overlap }]}>{state}</View> : state;
  if (query.data === undefined) {
    if (query.isError)
      return below(
        <ErrorState message={errorMessage(query.error, t)} onRetry={() => void query.refetch()} />,
      );
    return below(<LoadingState />);
  }
  if (query.data.length === 0) return below(empty);
  // Keep the list's own top padding and add the header overlap to it.
  const own = StyleSheet.flatten(contentContainerStyle);
  const ownTop = Number(own?.paddingTop ?? own?.padding ?? 0);
  const padTop = overlap > 0 ? { paddingTop: ownTop + overlap } : undefined;
  return (
    <FlatList
      data={select ? select(query.data) : query.data}
      contentContainerStyle={[contentContainerStyle, padTop]}
      scrollIndicatorInsets={overlap > 0 ? { top: overlap } : undefined}
      ListHeaderComponent={header}
      keyExtractor={(item) => item.id}
      renderItem={({ item }) => renderItem(item)}
      ItemSeparatorComponent={() =>
        gap !== undefined ? <View style={{ height: gap }} /> : <View style={styles.separator} />
      }
      refreshing={query.isRefetching}
      onRefresh={() => void query.refetch()}
      progressViewOffset={overlap}
      ListFooterComponent={
        footerNote !== undefined ? (
          <AppText variant="caption" color="textMuted" align="center" style={styles.footer}>
            {footerNote}
          </AppText>
        ) : undefined
      }
    />
  );
}

const styles = StyleSheet.create({
  state: { flex: 1 },
  separator: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  footer: { padding: spacing.lg },
});
