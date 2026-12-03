import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api';
import { queryString, type PagedResult } from '@/lib/paged';

export interface AuditEntry {
  id: number;
  createdAt: string;
  actorType: 'user' | 'admin' | 'system';
  actorId: string | null;
  actorName: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  dataJson: string | null;
}

export interface AuditFilters {
  action: string;
  entityType: string;
  /** IST calendar dates (YYYY-MM-DD), inclusive. */
  fromDate: string;
  toDate: string;
  page: number;
}

export const AUDIT_PAGE_SIZE = 50;

/** Start of an IST calendar day as an ISO timestamp. */
function istDayStart(date: string, addDays = 0): string {
  const [y, m, d] = date.split('-').map(Number);
  const utc = Date.UTC(y ?? 1970, (m ?? 1) - 1, (d ?? 1) + addDays) - 5.5 * 60 * 60 * 1000;
  return new Date(utc).toISOString();
}

export function useAuditLog(filters: AuditFilters) {
  return useQuery({
    queryKey: ['audit', filters],
    queryFn: ({ signal }) =>
      apiRequest<PagedResult<AuditEntry>>(
        `/admin/audit${queryString({
          action: filters.action,
          entityType: filters.entityType,
          from: filters.fromDate ? istDayStart(filters.fromDate) : undefined,
          to: filters.toDate ? istDayStart(filters.toDate, 1) : undefined,
          page: filters.page,
          pageSize: AUDIT_PAGE_SIZE,
        })}`,
        { signal },
      ),
    placeholderData: keepPreviousData,
  });
}

export function useAuditFilterOptions() {
  return useQuery({
    queryKey: ['audit', 'filters'],
    queryFn: ({ signal }) =>
      apiRequest<{ actions: string[]; entityTypes: string[] }>('/admin/audit/filters', { signal }),
    staleTime: 60_000,
  });
}
