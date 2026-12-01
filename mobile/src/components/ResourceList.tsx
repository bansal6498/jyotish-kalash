import type { UseQueryResult } from '@tanstack/react-query';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { ErrorState, LoadingState } from '@/components/StateViews';
import { errorMessage } from '@/lib/errors';
import { colors, spacing } from '@/theme';

interface ResourceListProps<T extends { id: string }> {
  query: UseQueryResult<T[]>;
  renderItem: (item: T) => ReactElement;
  empty: ReactElement;
  footerNote?: string | undefined;
}

/** Loading / error / empty / list states for a list query; shows cached data when offline. */
export function ResourceList<T extends { id: string }>({
  query,
  renderItem,
  empty,
  footerNote,
}: ResourceListProps<T>) {
  const { t } = useTranslation();
  if (query.data === undefined) {
    if (query.isError)
      return (
        <ErrorState message={errorMessage(query.error, t)} onRetry={() => void query.refetch()} />
      );
    return <LoadingState />;
  }
  if (query.data.length === 0) return empty;
  return (
    <FlatList
      data={query.data}
      keyExtractor={(item) => item.id}
      renderItem={({ item }) => renderItem(item)}
      ItemSeparatorComponent={() => <View style={styles.separator} />}
      refreshing={query.isRefetching}
      onRefresh={() => void query.refetch()}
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
  separator: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  footer: { padding: spacing.lg },
});
