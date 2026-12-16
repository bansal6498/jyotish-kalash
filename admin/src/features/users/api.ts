import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, apiRequest } from '@/lib/api';
import { queryString, type PagedResult } from '@/lib/paged';

export type UserStatus = 'active' | 'blocked';
export type Gender = 'male' | 'female' | 'other';

export interface UserListItem {
  id: string;
  phoneNumber: string;
  name: string | null;
  status: UserStatus;
  createdAt: string;
  lastLoginAt: string | null;
}

export interface BirthProfile {
  id: string;
  label: string;
  name: string;
  gender: Gender;
  birthDate: string;
  birthTime: string | null;
  timeUnknown: boolean;
  placeName: string;
  latitude: number;
  longitude: number;
  timeZoneId: string;
  isPrimary: boolean;
}

export interface Address {
  id: string;
  name: string;
  phone: string;
  line1: string;
  line2: string | null;
  city: string;
  state: string;
  pincode: string;
  landmark: string | null;
  isDefault: boolean;
}

export interface UserDetail {
  id: string;
  phoneNumber: string;
  name: string | null;
  email: string | null;
  gender: Gender | null;
  preferredLanguage: 'en' | 'hi';
  status: UserStatus;
  createdAt: string;
  lastLoginAt: string | null;
  birthProfiles: BirthProfile[];
  addresses: Address[];
}

export const USERS_PAGE_SIZE = 20;

export const userKeys = {
  all: ['users'] as const,
  list: (search: string, page: number) => ['users', 'list', search, page] as const,
  detail: (id: string) => ['users', 'detail', id] as const,
};

export function useUsers(search: string, page: number) {
  return useQuery({
    queryKey: userKeys.list(search, page),
    queryFn: ({ signal }) =>
      apiRequest<PagedResult<UserListItem>>(
        `/admin/users${queryString({ search, page, pageSize: USERS_PAGE_SIZE })}`,
        { signal },
      ),
    placeholderData: keepPreviousData,
  });
}

export function useUser(id: string) {
  return useQuery({
    queryKey: userKeys.detail(id),
    queryFn: ({ signal }) => apiRequest<UserDetail>(`/admin/users/${id}`, { signal }),
  });
}

export function useSetUserBlocked(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (blocked: boolean) =>
      apiRequest<undefined>(`/admin/users/${id}/${blocked ? 'block' : 'unblock'}`, {
        method: 'POST',
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: userKeys.all }),
  });
}

/** A paid booking or order still in progress; the API refuses deletion while any exist. */
export interface OpenItem {
  type: 'consultation' | 'shopOrder' | 'pooja';
  id: string;
  number: string;
}

/** The blocking items from a 409 `account.open_items`, or null for any other error. */
export function openItemsFrom(error: unknown): OpenItem[] | null {
  if (!(error instanceof ApiError) || error.code !== 'account.open_items') return null;
  const items = error.problem.items;
  if (!Array.isArray(items)) return [];
  return items.filter(
    (i): i is OpenItem =>
      typeof i === 'object' &&
      i !== null &&
      typeof (i as OpenItem).id === 'string' &&
      typeof (i as OpenItem).number === 'string' &&
      ['consultation', 'shopOrder', 'pooja'].includes((i as OpenItem).type),
  );
}

/** Owner only: deletes the account on the user's request (DELETE /admin/users/{id}). */
export function useDeleteUser(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => apiRequest<undefined>(`/admin/users/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: userKeys.all }),
  });
}
