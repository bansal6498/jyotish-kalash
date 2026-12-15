import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api';
import type { PurposePayment } from '@/features/payments/api';
import { queryString, type PagedResult } from '@/lib/paged';

export type ConsultationMode = 'audio' | 'video';
export type BookingStatus =
  'pendingPayment' | 'confirmed' | 'completed' | 'cancelled' | 'noShow' | 'expired';
export type DayOfWeek =
  'sunday' | 'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday';

/** Monday first, as the weekly editor shows them. */
export const WEEK_DAYS: readonly DayOfWeek[] = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
];

export const BOOKING_STATUSES: readonly BookingStatus[] = [
  'pendingPayment',
  'confirmed',
  'completed',
  'cancelled',
  'noShow',
  'expired',
];

export interface ConsultationType {
  id: string;
  nameEn: string;
  nameHi: string;
  durationMinutes: number;
  mode: ConsultationMode;
  pricePaise: number;
  isActive: boolean;
  sortOrder: number;
}

export type ConsultationTypeInput = Omit<ConsultationType, 'id'>;

export interface AvailabilityWindow {
  dayOfWeek: DayOfWeek;
  /** HH:mm:ss */
  startTime: string;
  endTime: string;
  isActive: boolean;
}

export interface BlockedPeriod {
  id: string;
  startAt: string;
  endAt: string;
  reason: string | null;
}

export interface BookingSettings {
  bufferMinutes: number;
  minNoticeHours: number;
  maxDaysAhead: number;
  holdMinutes: number;
  cancelBeforeHours: number;
  rescheduleBeforeHours: number;
  maxReschedules: number;
  latePaymentPolicy: LatePaymentPolicy;
}

export type LatePaymentPolicy = 'reconfirmIfFree' | 'refund';

export interface BookingListItem {
  id: string;
  bookingNumber: string;
  userId: string;
  userName: string | null;
  userPhone: string;
  typeNameEn: string;
  typeNameHi: string;
  mode: ConsultationMode;
  startAt: string;
  endAt: string;
  pricePaise: number;
  status: BookingStatus;
  hasMeetLink: boolean;
}

export interface BookingKundliSummary {
  lagnaSign: string;
  moonSign: string;
  moonNakshatra: string;
  moonPada: number;
  isManglik: boolean;
}

export interface BookingDetail {
  booking: BookingListItem;
  userEmail: string | null;
  question: string | null;
  birthProfile: {
    id: string;
    name: string;
    label: string;
    birthDate: string;
    birthTime: string | null;
    placeName: string;
    kundli: BookingKundliSummary | null;
  } | null;
  meetLink: string | null;
  adminNotes: string | null;
  holdExpiresAt: string | null;
  rescheduleCount: number;
  cancelledAt: string | null;
  cancelReason: string | null;
  cancelledBy: string | null;
  completedAt: string | null;
  createdAt: string;
  payment: PurposePayment | null;
}

export interface BookingFilters {
  from?: string;
  to?: string;
  status?: BookingStatus | '';
  search?: string;
  page: number;
}

export const BOOKINGS_PAGE_SIZE = 20;
/** Google Meet links look like https://meet.google.com/abc-defg-hij (same rule as the API). */
export const MEET_LINK_PATTERN =
  /^https:\/\/meet\.google\.com\/[a-z]{3}-[a-z]{4}-[a-z]{3}(\?\S*)?$/;

/** ₹2,100 from 210000 paise. */
export function formatRupees(paise: number, locale: string): string {
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: paise % 100 === 0 ? 0 : 2,
  }).format(paise / 100);
}

/** Whether a booking still holds its time (pending or confirmed). */
export function isOpen(status: BookingStatus): boolean {
  return status === 'pendingPayment' || status === 'confirmed';
}

const keys = {
  all: ['consultations'] as const,
  types: ['consultations', 'types'] as const,
  availability: ['consultations', 'availability'] as const,
  blocked: ['consultations', 'blocked'] as const,
  settings: ['consultations', 'settings'] as const,
  bookings: (filters: BookingFilters) => ['consultations', 'bookings', filters] as const,
  calendar: (from: string, to: string) => ['consultations', 'calendar', from, to] as const,
  booking: (id: string) => ['consultations', 'booking', id] as const,
};

const BASE = '/admin/consultations';

// ---------- Types ----------

export function useConsultationTypes() {
  return useQuery({
    queryKey: keys.types,
    queryFn: ({ signal }) => apiRequest<ConsultationType[]>(`${BASE}/types`, { signal }),
  });
}

export function useSaveConsultationType() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...input }: ConsultationTypeInput & { id?: string }) =>
      apiRequest<ConsultationType>(id ? `${BASE}/types/${id}` : `${BASE}/types`, {
        method: id ? 'PUT' : 'POST',
        body: input,
      }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: keys.types }),
  });
}

export function useDeleteConsultationType() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiRequest<undefined>(`${BASE}/types/${id}`, { method: 'DELETE' }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: keys.types }),
  });
}

// ---------- Availability and blocked time ----------

export function useAvailability() {
  return useQuery({
    queryKey: keys.availability,
    queryFn: ({ signal }) => apiRequest<AvailabilityWindow[]>(`${BASE}/availability`, { signal }),
  });
}

export function useSaveAvailability() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (windows: AvailabilityWindow[]) =>
      apiRequest<AvailabilityWindow[]>(`${BASE}/availability`, {
        method: 'PUT',
        body: { windows },
      }),
    onSuccess: (saved) => {
      queryClient.setQueryData(keys.availability, saved);
    },
  });
}

export function useBlockedPeriods() {
  return useQuery({
    queryKey: keys.blocked,
    queryFn: ({ signal }) => apiRequest<BlockedPeriod[]>(`${BASE}/blocked`, { signal }),
  });
}

export function useCreateBlockedPeriod() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { startAt: string; endAt: string; reason: string | null }) =>
      apiRequest<{ period: BlockedPeriod; overlappingBookings: BookingListItem[] }>(
        `${BASE}/blocked`,
        { method: 'POST', body: input },
      ),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: keys.blocked }),
  });
}

export function useDeleteBlockedPeriod() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiRequest<undefined>(`${BASE}/blocked/${id}`, { method: 'DELETE' }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: keys.blocked }),
  });
}

// ---------- Rules ----------

export function useBookingSettings() {
  return useQuery({
    queryKey: keys.settings,
    queryFn: ({ signal }) => apiRequest<BookingSettings>(`${BASE}/settings`, { signal }),
  });
}

export function useSaveBookingSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (settings: BookingSettings) =>
      apiRequest<BookingSettings>(`${BASE}/settings`, { method: 'PUT', body: settings }),
    onSuccess: (saved) => {
      queryClient.setQueryData(keys.settings, saved);
    },
  });
}

// ---------- Bookings ----------

export function useBookings(filters: BookingFilters) {
  return useQuery({
    queryKey: keys.bookings(filters),
    queryFn: ({ signal }) =>
      apiRequest<PagedResult<BookingListItem>>(
        `${BASE}/bookings${queryString({ ...filters, pageSize: BOOKINGS_PAGE_SIZE })}`,
        { signal },
      ),
    placeholderData: (previous) => previous,
  });
}

export function useBookingCalendar(from: string, to: string) {
  return useQuery({
    queryKey: keys.calendar(from, to),
    queryFn: ({ signal }) =>
      apiRequest<BookingListItem[]>(`${BASE}/calendar${queryString({ from, to })}`, { signal }),
  });
}

export function useBooking(id: string | null) {
  return useQuery({
    queryKey: keys.booking(id ?? ''),
    queryFn: ({ signal }) => apiRequest<BookingDetail>(`${BASE}/bookings/${id ?? ''}`, { signal }),
    enabled: id !== null,
  });
}

/** Actions on one booking. Each returns the fresh detail and refreshes lists and the calendar. */
export function useBookingActions(id: string) {
  const queryClient = useQueryClient();
  const onSuccess = (detail: BookingDetail) => {
    queryClient.setQueryData(keys.booking(id), detail);
    void queryClient.invalidateQueries({ queryKey: ['consultations', 'bookings'] });
    void queryClient.invalidateQueries({ queryKey: ['consultations', 'calendar'] });
  };
  const post = (path: string, body?: unknown, method: 'POST' | 'PUT' = 'POST') =>
    apiRequest<BookingDetail>(`${BASE}/bookings/${id}/${path}`, { method, body });

  return {
    setMeetLink: useMutation({
      mutationFn: (meetLink: string | null) => post('meet-link', { meetLink }, 'PUT'),
      onSuccess,
    }),
    setNotes: useMutation({
      mutationFn: (adminNotes: string | null) => post('notes', { adminNotes }, 'PUT'),
      onSuccess,
    }),
    complete: useMutation({ mutationFn: () => post('complete'), onSuccess }),
    noShow: useMutation({ mutationFn: () => post('no-show'), onSuccess }),
    cancel: useMutation({ mutationFn: (reason: string) => post('cancel', { reason }), onSuccess }),
  };
}
