import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api';
import { queryString, type PagedResult } from '@/lib/paged';

export type AnnouncementAudience = 'all' | 'language';
export type AnnouncementLanguage = 'en' | 'hi';
/** Updates are on by default for users; marketing is opt-in. */
export type AnnouncementCategory = 'updates' | 'marketing';

export interface AnnouncementRequest {
  titleEn: string;
  titleHi: string;
  bodyEn: string;
  bodyHi: string;
  audience: AnnouncementAudience;
  language: AnnouncementLanguage | null;
  category: AnnouncementCategory;
}

export interface AnnouncementPreview {
  matching: number;
  recipients: number;
  optedOut: number;
  devices: number;
}

export interface Announcement extends AnnouncementRequest {
  id: string;
  sentBy: string | null;
  sentAt: string;
  recipientCount: number;
  pushCount: number;
}

export const ANNOUNCEMENTS_PAGE_SIZE = 10;

const keys = {
  all: ['announcements'] as const,
  list: (page: number) => ['announcements', 'list', page] as const,
};

export function useAnnouncements(page: number) {
  return useQuery({
    queryKey: keys.list(page),
    queryFn: ({ signal }) =>
      apiRequest<PagedResult<Announcement>>(
        `/admin/announcements${queryString({ page, pageSize: ANNOUNCEMENTS_PAGE_SIZE })}`,
        { signal },
      ),
    placeholderData: keepPreviousData,
  });
}

export function usePreviewAnnouncement() {
  return useMutation({
    mutationFn: (input: AnnouncementRequest) =>
      apiRequest<AnnouncementPreview>('/admin/announcements/preview', {
        method: 'POST',
        body: input,
      }),
  });
}

export function useSendAnnouncement() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: AnnouncementRequest) =>
      apiRequest<Announcement>('/admin/announcements', { method: 'POST', body: input }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: keys.all });
      void queryClient.invalidateQueries({ queryKey: ['audit'] });
    },
  });
}
