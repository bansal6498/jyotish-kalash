import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import {
  bookingPageSchema,
  bookingSchema,
  catalogSchema,
  slotDaySchema,
  type Booking,
} from '@/features/consultations/schemas';
import { apiRequest } from '@/lib/api';
import { useSignedIn } from '@/stores/session';

export * from '@/features/consultations/schemas';

export const BOOKING_SCOPES = ['upcoming', 'past', 'cancelled'] as const;
export type BookingScope = (typeof BOOKING_SCOPES)[number];

/** One page is plenty for a person's own consultations. */
const MY_PAGE_SIZE = 50;

export const consultationKeys = {
  all: ['consultations'] as const,
  catalog: ['consultations', 'catalog'] as const,
  slots: (typeId: string) => ['consultations', 'slots', typeId] as const,
  mine: (scope: BookingScope) => ['consultations', 'mine', scope] as const,
  booking: (id: string) => ['consultations', 'booking', id] as const,
};

/** Astrologer, the types on offer and the booking rules (open to guests). */
export function useConsultationCatalog() {
  return useQuery({
    queryKey: consultationKeys.catalog,
    queryFn: ({ signal }) =>
      apiRequest('/consultations/types', catalogSchema, { auth: 'optional', signal }),
    meta: { persist: true },
  });
}

/** Free slots per IST day for a type, from today to the last bookable day. */
export function useSlots(typeId: string | undefined) {
  return useQuery({
    queryKey: consultationKeys.slots(typeId ?? ''),
    queryFn: ({ signal }) =>
      apiRequest(
        `/consultations/slots?typeId=${encodeURIComponent(typeId ?? '')}`,
        z.array(slotDaySchema),
        { auth: 'optional', signal },
      ),
    enabled: typeId !== undefined,
    // Slots go quickly; always ask again when the screen comes back.
    staleTime: 0,
  });
}

export function useMyBookings(scope: BookingScope) {
  const signedIn = useSignedIn();
  return useQuery({
    queryKey: consultationKeys.mine(scope),
    queryFn: ({ signal }) =>
      apiRequest(
        `/me/consultations?scope=${scope}&pageSize=${String(MY_PAGE_SIZE)}`,
        bookingPageSchema,
        { signal },
      ),
    select: (page) => page.items,
    enabled: signedIn,
  });
}

export function useBooking(id: string) {
  return useQuery({
    queryKey: consultationKeys.booking(id),
    queryFn: ({ signal }) => apiRequest(`/me/consultations/${id}`, bookingSchema, { signal }),
  });
}

function useAfterChange() {
  const queryClient = useQueryClient();
  return (booking: Booking) => {
    queryClient.setQueryData(consultationKeys.booking(booking.id), booking);
    // Lists and slots all move with a booking change.
    return queryClient.invalidateQueries({ queryKey: consultationKeys.all });
  };
}

export interface CreateBookingRequest {
  typeId: string;
  startAt: string;
  birthProfileId: string | null;
  question: string | null;
}

export function useCreateBooking() {
  const afterChange = useAfterChange();
  return useMutation({
    mutationFn: (request: CreateBookingRequest) =>
      apiRequest('/consultations/bookings', bookingSchema, { method: 'POST', body: request }),
    onSuccess: afterChange,
  });
}

export function useCancelBooking(id: string) {
  const afterChange = useAfterChange();
  return useMutation({
    mutationFn: (reason: string | null) =>
      apiRequest(`/me/consultations/${id}/cancel`, bookingSchema, {
        method: 'POST',
        body: { reason },
      }),
    onSuccess: afterChange,
  });
}

export function useRescheduleBooking(id: string) {
  const afterChange = useAfterChange();
  return useMutation({
    mutationFn: (startAt: string) =>
      apiRequest(`/me/consultations/${id}/reschedule`, bookingSchema, {
        method: 'POST',
        body: { startAt },
      }),
    onSuccess: afterChange,
  });
}
