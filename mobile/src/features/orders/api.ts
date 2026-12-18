import { BOOKING_SCOPES, useMyBookings as useMyConsultations } from '@/features/consultations/api';
import type { Booking } from '@/features/consultations/schemas';
import { useMyBookings as useMyPoojas } from '@/features/pooja/api';
import type { PoojaBookingListItem } from '@/features/pooja/schemas';
import { useMyOrders } from '@/features/shop/api';
import type { ShopOrderListItem } from '@/features/shop/schemas';
import type { ListQuery } from '@/components/ResourceList';

export const ORDER_FILTERS = ['all', 'consultations', 'poojas', 'shop'] as const;
export type OrderFilter = (typeof ORDER_FILTERS)[number];

/** One purchase of any kind, tagged so each shows with its own card. */
export type OrderEntry =
  | { kind: 'consultation'; id: string; createdAt: string; booking: Booking }
  | { kind: 'pooja'; id: string; createdAt: string; booking: PoojaBookingListItem }
  | { kind: 'shop'; id: string; createdAt: string; order: ShopOrderListItem };

/** Consultations, poojas and shop orders in one list, newest first. */
export function useAllOrders(filter: OrderFilter): ListQuery<OrderEntry> {
  const upcoming = useMyConsultations(BOOKING_SCOPES[0]);
  const past = useMyConsultations(BOOKING_SCOPES[1]);
  const cancelled = useMyConsultations(BOOKING_SCOPES[2]);
  const poojas = useMyPoojas();
  const orders = useMyOrders();

  const sources = [
    ...(filter === 'all' || filter === 'consultations' ? [upcoming, past, cancelled] : []),
    ...(filter === 'all' || filter === 'poojas' ? [poojas] : []),
    ...(filter === 'all' || filter === 'shop' ? [orders] : []),
  ];

  const entries: OrderEntry[] = [];
  if (filter === 'all' || filter === 'consultations') {
    for (const b of [...(upcoming.data ?? []), ...(past.data ?? []), ...(cancelled.data ?? [])])
      entries.push({ kind: 'consultation', id: `c-${b.id}`, createdAt: b.createdAt, booking: b });
  }
  if (filter === 'all' || filter === 'poojas') {
    for (const b of poojas.data ?? [])
      entries.push({ kind: 'pooja', id: `p-${b.id}`, createdAt: b.createdAt, booking: b });
  }
  if (filter === 'all' || filter === 'shop') {
    for (const o of orders.data ?? [])
      entries.push({ kind: 'shop', id: `s-${o.id}`, createdAt: o.createdAt, order: o });
  }
  entries.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const failed = sources.find((s) => s.isError);
  // Show what has loaded once every source has answered (or one failed with nothing to show).
  const loading = sources.some((s) => s.data === undefined && !s.isError);
  return {
    data: loading || (failed && entries.length === 0) ? undefined : entries,
    isError: failed !== undefined && entries.length === 0,
    error: failed?.error ?? null,
    isRefetching: sources.some((s) => s.isRefetching),
    refetch: () => Promise.all(sources.map((s) => s.refetch())) as never,
  } as ListQuery<OrderEntry>;
}
