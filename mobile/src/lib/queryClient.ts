import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { focusManager, onlineManager, QueryClient } from '@tanstack/react-query';
import { AppState, Platform } from 'react-native';
import { ApiError, NetworkError } from '@/lib/api';
import { appVersion } from '@/lib/env';

const DAY_MS = 24 * 60 * 60 * 1000;
export const CACHE_MAX_AGE_MS = 7 * DAY_MS;

// TanStack Query pauses queries and mutations while offline and refetches on reconnect.
// On the web its default listener (navigator.onLine + window online/offline events) is used.
if (Platform.OS !== 'web') {
  onlineManager.setEventListener((setOnline) =>
    NetInfo.addEventListener((state) => {
      setOnline(state.isConnected !== false);
    }),
  );
}

// Refetch stale queries when the app comes back to the foreground.
AppState.addEventListener('change', (status) => {
  if (Platform.OS !== 'web') focusManager.setFocused(status === 'active');
});

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      // Must be at least the persisted max age, or restored data is garbage-collected.
      gcTime: CACHE_MAX_AGE_MS,
      retry: (failureCount, error) => {
        if (error instanceof ApiError && error.status < 500) return false;
        return failureCount < 2 || error instanceof NetworkError;
      },
    },
    mutations: { retry: false },
  },
});

export const queryPersister = createAsyncStoragePersister({
  storage: AsyncStorage,
  key: 'query-cache',
  throttleTime: 1000,
});

/**
 * Restored data skips the API response schemas, so data saved in an older shape can crash a screen.
 * Bump this whenever a persisted response gains or changes a field: an OTA update keeps the app
 * version, so the version alone does not drop the old cache.
 * 2: Panchang gained `choghadiya`.
 */
export const CACHE_SCHEMA_VERSION = 2;

export const persistOptions = {
  persister: queryPersister,
  maxAge: CACHE_MAX_AGE_MS,
  // A new app version or cache schema version drops the old cache.
  buster: `${appVersion}-${CACHE_SCHEMA_VERSION}`,
  dehydrateOptions: {
    // Only successful queries that opt in (meta.persist) are written to disk.
    shouldDehydrateQuery: (query: { state: { status: string }; meta?: Record<string, unknown> }) =>
      query.state.status === 'success' && query.meta?.persist === true,
  },
};

/** Removes all cached server data, in memory and on disk (logout). */
export async function clearQueryCache(): Promise<void> {
  queryClient.clear();
  await queryPersister.removeClient();
}
