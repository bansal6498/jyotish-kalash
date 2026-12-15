import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  notificationPageSchema,
  notificationSettingsSchema,
  unreadCountSchema,
  type NotificationSettings,
} from '@/features/notifications/schemas';
import { apiRequest } from '@/lib/api';
import { useSignedIn } from '@/stores/session';

export * from '@/features/notifications/schemas';

/** One page is plenty for an inbox. */
const INBOX_PAGE_SIZE = 50;

export const notificationKeys = {
  all: ['notifications'] as const,
  inbox: ['notifications', 'inbox'] as const,
  unread: ['notifications', 'unread'] as const,
  settings: ['notifications', 'settings'] as const,
};

export function useNotifications() {
  const signedIn = useSignedIn();
  return useQuery({
    queryKey: notificationKeys.inbox,
    queryFn: ({ signal }) =>
      apiRequest(`/me/notifications?pageSize=${String(INBOX_PAGE_SIZE)}`, notificationPageSchema, {
        signal,
      }),
    select: (page) => page.items,
    enabled: signedIn,
  });
}

export function useUnreadCount() {
  const signedIn = useSignedIn();
  return useQuery({
    queryKey: notificationKeys.unread,
    queryFn: ({ signal }) =>
      apiRequest('/me/notifications/unread-count', unreadCountSchema, { signal }),
    select: (result) => result.count,
    enabled: signedIn,
    staleTime: 30_000,
  });
}

/** Marks one entry read on the server (no response body). */
export function markNotificationRead(id: string) {
  return apiRequest(`/me/notifications/${id}/read`, null, { method: 'POST' });
}

export function useMarkRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: markNotificationRead,
    onSettled: () => queryClient.invalidateQueries({ queryKey: notificationKeys.all }),
  });
}

export function useMarkAllRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => apiRequest('/me/notifications/read-all', null, { method: 'POST' }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: notificationKeys.all }),
  });
}

export function useNotificationSettings() {
  const signedIn = useSignedIn();
  return useQuery({
    queryKey: notificationKeys.settings,
    queryFn: ({ signal }) =>
      apiRequest('/me/notification-settings', notificationSettingsSchema, { signal }),
    enabled: signedIn,
  });
}

/** Saves all four toggles; the screen shows the new value at once and puts it back on failure. */
export function useSaveNotificationSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (settings: NotificationSettings) =>
      apiRequest('/me/notification-settings', notificationSettingsSchema, {
        method: 'PUT',
        body: settings,
      }),
    onMutate: async (settings) => {
      await queryClient.cancelQueries({ queryKey: notificationKeys.settings });
      const previous = queryClient.getQueryData<NotificationSettings>(notificationKeys.settings);
      queryClient.setQueryData(notificationKeys.settings, settings);
      return { previous };
    },
    onError: (_error, _settings, context) => {
      if (context?.previous) queryClient.setQueryData(notificationKeys.settings, context.previous);
    },
    onSuccess: (saved) => {
      queryClient.setQueryData(notificationKeys.settings, saved);
    },
  });
}
