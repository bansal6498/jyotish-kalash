import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { PaymentStatus } from '@/features/payments/api';
import { apiRequest, apiText } from '@/lib/api';
import { queryString, type PagedResult } from '@/lib/paged';

export const POOJA_PAGE_SIZE = 50;

export type PoojaBookingStatus =
  | 'pendingPayment'
  | 'advancePaid'
  | 'fullyPaid'
  | 'scheduled'
  | 'completed'
  | 'cancelled'
  | 'refunded'
  | 'expired';

/** Statuses offered in the "All bookings" filter, in working order. */
export const FILTER_STATUSES: readonly PoojaBookingStatus[] = [
  'advancePaid',
  'fullyPaid',
  'scheduled',
  'completed',
  'refunded',
  'cancelled',
  'pendingPayment',
  'expired',
];

export interface PoojaPlace {
  id: string;
  nameEn: string;
  nameHi: string;
  /** Null: the pooja's price. */
  pricePaise: number | null;
  sortOrder: number;
  isActive: boolean;
}

export interface Pooja {
  id: string;
  nameEn: string;
  nameHi: string;
  descriptionEn: string | null;
  descriptionHi: string | null;
  benefitsEn: string | null;
  benefitsHi: string | null;
  imageUrl: string | null;
  durationEn: string | null;
  durationHi: string | null;
  pricePaise: number;
  advanceEnabled: boolean;
  advancePercent: number;
  cancellationFeePercent: number;
  maxParticipants: number;
  sortOrder: number;
  isActive: boolean;
  places: PoojaPlace[];
  openBookings: number;
}

export interface SavePoojaPlace {
  id: string | null;
  nameEn: string;
  nameHi: string;
  pricePaise: number | null;
  isActive: boolean;
}

export interface SavePoojaRequest {
  nameEn: string;
  nameHi: string;
  descriptionEn: string | null;
  descriptionHi: string | null;
  benefitsEn: string | null;
  benefitsHi: string | null;
  imageUrl: string | null;
  durationEn: string | null;
  durationHi: string | null;
  pricePaise: number;
  advanceEnabled: boolean;
  advancePercent: number;
  cancellationFeePercent: number;
  maxParticipants: number;
  sortOrder: number;
  isActive: boolean;
  places: SavePoojaPlace[];
}

export interface Participant {
  name: string;
  dateOfBirth: string;
  birthTime: string;
  birthPlace: string;
  fatherName: string;
  grandfatherName: string;
  gotra: string;
}

export interface BookingPayment {
  paymentId: string;
  amountPaise: number;
  refundedPaise: number;
  status: PaymentStatus;
  invoiceNumber: string | null;
  paidAt: string | null;
}

export interface PoojaBooking {
  id: string;
  bookingNumber: string;
  status: PoojaBookingStatus;
  poojaId: string;
  placeId: string;
  poojaNameEn: string;
  poojaNameHi: string;
  placeNameEn: string;
  placeNameHi: string;
  imageUrl: string | null;
  participants: Participant[];
  sankalpText: string | null;
  preferredDate: string | null;
  poojaDate: string | null;
  muhuratText: string | null;
  pricePaise: number;
  payAdvance: boolean;
  advancePaise: number;
  paidPaise: number;
  balancePaise: number;
  nextPaymentPaise: number;
  canPay: boolean;
  canCancel: boolean;
  cancellationFeePercent: number;
  cancellationFeePaise: number;
  cancelReason: string | null;
  certificateAvailable: boolean;
  canRebook: boolean;
  expiresAt: string | null;
  payments: BookingPayment[];
  createdAt: string;
  completedAt: string | null;
}

export interface AdminBookingListItem {
  id: string;
  bookingNumber: string;
  status: PoojaBookingStatus;
  userId: string;
  userName: string | null;
  poojaNameEn: string;
  placeNameEn: string;
  preferredDate: string | null;
  poojaDate: string | null;
  muhuratText: string | null;
  participantCount: number;
  pricePaise: number;
  paidPaise: number;
  createdAt: string;
}

export interface AdminBooking {
  booking: PoojaBooking;
  userId: string;
  userName: string | null;
  userPhone: string | null;
  adminNotes: string | null;
  completionOverrideReason: string | null;
  earliestDate: string;
  canSchedule: boolean;
  canComplete: boolean;
  completeNeedsOverride: boolean;
  canCancel: boolean;
}

export type BookingView = 'awaitingDate' | 'schedule' | '';

export interface BookingFilters {
  view: BookingView;
  from: string;
  to: string;
  status: PoojaBookingStatus | '';
  search: string;
  page: number;
}

const keys = {
  all: ['pooja'] as const,
  poojas: () => ['pooja', 'catalogue'] as const,
  bookings: (filters: BookingFilters) => ['pooja', 'bookings', filters] as const,
  booking: (id: string) => ['pooja', 'booking', id] as const,
};

// ---------- Catalogue ----------

export function usePoojas() {
  return useQuery({
    queryKey: keys.poojas(),
    queryFn: ({ signal }) => apiRequest<Pooja[]>('/admin/poojas', { signal }),
  });
}

export function useSavePooja() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, request }: { id: string | null; request: SavePoojaRequest }) =>
      id
        ? apiRequest<Pooja>(`/admin/poojas/${id}`, { method: 'PUT', body: request })
        : apiRequest<Pooja>('/admin/poojas', { method: 'POST', body: request }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: keys.poojas() }),
  });
}

// ---------- Bookings ----------

export function useBookings(filters: BookingFilters) {
  return useQuery({
    queryKey: keys.bookings(filters),
    queryFn: ({ signal }) =>
      apiRequest<PagedResult<AdminBookingListItem>>(
        `/admin/pooja-bookings${queryString({
          view: filters.view,
          from: filters.view === 'schedule' ? filters.from : '',
          to: filters.view === 'schedule' ? filters.to : '',
          status: filters.status,
          q: filters.search.trim(),
          page: filters.page,
          pageSize: POOJA_PAGE_SIZE,
        })}`,
        { signal },
      ),
    placeholderData: keepPreviousData,
  });
}

export function useBooking(id: string | null) {
  return useQuery({
    queryKey: keys.booking(id ?? ''),
    queryFn: ({ signal }) =>
      apiRequest<AdminBooking>(`/admin/pooja-bookings/${id ?? ''}`, { signal }),
    enabled: id !== null,
  });
}

function useBookingAction<TBody>(id: string, action: string, method: 'POST' | 'PUT' = 'POST') {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: TBody) =>
      apiRequest<AdminBooking>(`/admin/pooja-bookings/${id}/${action}`, { method, body }),
    onSuccess: (booking) => {
      queryClient.setQueryData(keys.booking(id), booking);
      void queryClient.invalidateQueries({ queryKey: ['pooja', 'bookings'] });
      void queryClient.invalidateQueries({ queryKey: keys.poojas() });
      void queryClient.invalidateQueries({ queryKey: ['payments'] });
    },
  });
}

export const useScheduleBooking = (id: string) =>
  useBookingAction<{ poojaDate: string; muhuratText: string | null }>(id, 'schedule');

export const useCompleteBooking = (id: string) =>
  useBookingAction<{ overrideReason: string | null }>(id, 'complete');

export const useCancelBooking = (id: string) =>
  useBookingAction<{ reason: string; deductFee: boolean }>(id, 'cancel');

export const useBookingNotes = (id: string) =>
  useBookingAction<{ adminNotes: string | null }>(id, 'notes', 'PUT');

/** The certificate as printable HTML (only once completed). */
export function fetchCertificateHtml(id: string): Promise<string> {
  return apiText(`/admin/pooja-bookings/${id}/certificate`);
}
