import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api';
import { queryString, type PagedResult } from '@/lib/paged';

export type PaymentStatus =
  'created' | 'authorized' | 'captured' | 'failed' | 'refunded' | 'partiallyRefunded';
export type PaymentPurposeType = 'consultation' | 'shopOrder' | 'pooja';
export type RefundStatus = 'pending' | 'processed' | 'failed';

export const PAYMENT_STATUSES: readonly PaymentStatus[] = [
  'captured',
  'partiallyRefunded',
  'refunded',
  'authorized',
  'failed',
  'created',
];

export interface PaymentListItem {
  id: string;
  purposeType: PaymentPurposeType;
  purposeId: string;
  purposeReference: string | null;
  description: string;
  userId: string;
  userName: string | null;
  userPhone: string;
  amountPaise: number;
  refundedPaise: number;
  status: PaymentStatus;
  method: string | null;
  razorpayOrderId: string;
  razorpayPaymentId: string | null;
  invoiceNumber: string | null;
  createdAt: string;
  capturedAt: string | null;
}

export interface RefundItem {
  id: string;
  amountPaise: number;
  status: RefundStatus;
  razorpayRefundId: string | null;
  reason: string;
  initiatedBy: string | null;
  error: string | null;
  createdAt: string;
  processedAt: string | null;
}

export interface PaymentDetail {
  payment: PaymentListItem;
  failureReason: string | null;
  fulfilledAt: string | null;
  refundablePaise: number;
  refunds: RefundItem[];
}

export interface PaymentTotals {
  capturedPaise: number;
  refundedPaise: number;
  netPaise: number;
  paymentCount: number;
}

export interface PaymentSummary {
  from: string;
  to: string;
  totals: PaymentTotals;
  today: PaymentTotals;
  thisMonth: PaymentTotals;
  days: { date: string; totals: PaymentTotals }[];
}

/** Payment as shown on a booking. */
export interface PurposePayment {
  id: string;
  status: PaymentStatus;
  amountPaise: number;
  refundedPaise: number;
  refundPending: boolean;
}

export interface PaymentFilters {
  /** IST calendar dates (YYYY-MM-DD), inclusive. */
  from: string;
  to: string;
  status: PaymentStatus | '';
  purposeType: PaymentPurposeType | '';
  search: string;
  page: number;
}

export const PAYMENTS_PAGE_SIZE = 20;

const keys = {
  all: ['payments'] as const,
  list: (filters: PaymentFilters) => ['payments', 'list', filters] as const,
  detail: (id: string) => ['payments', 'detail', id] as const,
  summary: ['payments', 'summary'] as const,
};

export function usePayments(filters: PaymentFilters) {
  return useQuery({
    queryKey: keys.list(filters),
    queryFn: ({ signal }) =>
      apiRequest<PagedResult<PaymentListItem>>(
        `/admin/payments${queryString({
          from: filters.from,
          to: filters.to,
          status: filters.status,
          purposeType: filters.purposeType,
          search: filters.search.trim(),
          page: filters.page,
          pageSize: PAYMENTS_PAGE_SIZE,
        })}`,
        { signal },
      ),
    placeholderData: keepPreviousData,
  });
}

export function usePayment(id: string | null) {
  return useQuery({
    queryKey: keys.detail(id ?? ''),
    queryFn: ({ signal }) => apiRequest<PaymentDetail>(`/admin/payments/${id ?? ''}`, { signal }),
    enabled: id !== null,
  });
}

export function usePaymentSummary() {
  return useQuery({
    queryKey: keys.summary,
    queryFn: ({ signal }) => apiRequest<PaymentSummary>('/admin/payments/summary', { signal }),
    staleTime: 60_000,
  });
}

export interface RefundInput {
  /** Null refunds everything still refundable. */
  amountPaise: number | null;
  reason: string;
}

export function useRefund(paymentId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: RefundInput) =>
      apiRequest<PaymentDetail>(`/admin/payments/${paymentId}/refunds`, {
        method: 'POST',
        body: input,
      }),
    onSuccess: (detail) => {
      queryClient.setQueryData(keys.detail(paymentId), detail);
      void queryClient.invalidateQueries({ queryKey: keys.all });
      void queryClient.invalidateQueries({ queryKey: ['consultations'] });
    },
  });
}
