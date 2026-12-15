import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import {
  poojaBookingPageSchema,
  poojaBookingSchema,
  poojaListItemSchema,
  poojaSchema,
  type Participant,
  type PoojaBooking,
} from '@/features/pooja/schemas';
import { apiRequest, apiText } from '@/lib/api';
import { useSignedIn } from '@/stores/session';

export * from '@/features/pooja/schemas';

const BOOKING_PAGE_SIZE = 50;

// Everything under 'poojas', so a finished payment (usePayment) refreshes the bookings too.
export const poojaKeys = {
  all: ['poojas'] as const,
  list: ['poojas', 'list'] as const,
  pooja: (id: string) => ['poojas', 'pooja', id] as const,
  bookings: ['poojas', 'bookings'] as const,
  booking: (id: string) => ['poojas', 'bookings', id] as const,
};

export function usePoojas() {
  return useQuery({
    queryKey: poojaKeys.list,
    queryFn: ({ signal }) =>
      apiRequest('/poojas', z.array(poojaListItemSchema), { auth: 'optional', signal }),
    meta: { persist: true },
  });
}

export function usePooja(id: string) {
  return useQuery({
    queryKey: poojaKeys.pooja(id),
    queryFn: ({ signal }) => apiRequest(`/poojas/${id}`, poojaSchema, { auth: 'optional', signal }),
  });
}

export interface CreateBookingRequest {
  poojaId: string;
  placeId: string;
  participants: Participant[];
  sankalpText: string | null;
  preferredDate: string | null;
  payAdvance: boolean;
}

function useAfterBookingChange() {
  const queryClient = useQueryClient();
  return (booking: PoojaBooking) => {
    queryClient.setQueryData(poojaKeys.booking(booking.id), booking);
    return queryClient.invalidateQueries({ queryKey: poojaKeys.bookings, exact: true });
  };
}

/** Creates an unpaid booking; the API prices it from the pooja and place. */
export function useCreateBooking() {
  const afterChange = useAfterBookingChange();
  return useMutation({
    mutationFn: (request: CreateBookingRequest) =>
      apiRequest('/pooja-bookings', poojaBookingSchema, { method: 'POST', body: request }),
    onSuccess: afterChange,
  });
}

export function useMyBookings() {
  const signedIn = useSignedIn();
  return useQuery({
    queryKey: poojaKeys.bookings,
    queryFn: ({ signal }) =>
      apiRequest(
        `/me/pooja-bookings?pageSize=${String(BOOKING_PAGE_SIZE)}`,
        poojaBookingPageSchema,
        { signal },
      ),
    select: (page) => page.items,
    enabled: signedIn,
  });
}

export function useBooking(id: string) {
  return useQuery({
    queryKey: poojaKeys.booking(id),
    queryFn: ({ signal }) => apiRequest(`/me/pooja-bookings/${id}`, poojaBookingSchema, { signal }),
  });
}

export function useCancelBooking(id: string) {
  const afterChange = useAfterBookingChange();
  return useMutation({
    mutationFn: (reason: string | null) =>
      apiRequest(`/me/pooja-bookings/${id}/cancel`, poojaBookingSchema, {
        method: 'POST',
        body: { reason },
      }),
    onSuccess: afterChange,
  });
}

/** A new unpaid booking with the same participants and sankalp, at today's price. */
export function useRebook(id: string) {
  const afterChange = useAfterBookingChange();
  return useMutation({
    mutationFn: () =>
      apiRequest(`/me/pooja-bookings/${id}/rebook`, poojaBookingSchema, {
        method: 'POST',
        body: {},
      }),
    onSuccess: afterChange,
  });
}

/** The certificate of a completed pooja, as an HTML page. */
export function fetchCertificateHtml(bookingId: string): Promise<string> {
  return apiText(`/me/pooja-bookings/${bookingId}/certificate`, 'text/html');
}
