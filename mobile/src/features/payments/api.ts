import { useQuery } from '@tanstack/react-query';
import type { CheckoutSuccess } from '@/features/payments/checkoutTypes';
import {
  checkoutSchema,
  paymentDetailSchema,
  paymentPageSchema,
  type PaymentPurpose,
} from '@/features/payments/schemas';
import { apiRequest } from '@/lib/api';
import { useSignedIn } from '@/stores/session';

export * from '@/features/payments/schemas';

/** One page is plenty for a person's own payments. */
const MY_PAGE_SIZE = 50;

export const paymentKeys = {
  all: ['payments'] as const,
  mine: ['payments', 'mine'] as const,
  detail: (id: string) => ['payments', 'detail', id] as const,
};

/** Asks the API for a Razorpay order; the API prices it. */
export function createPayment(purposeType: PaymentPurpose, purposeId: string) {
  return apiRequest('/payments', checkoutSchema, {
    method: 'POST',
    body: { purposeType, purposeId },
  });
}

/** Sends what Checkout returned; the API checks the signature and confirms the purchase. */
export function verifyPayment(result: CheckoutSuccess) {
  return apiRequest('/payments/verify', paymentDetailSchema, {
    method: 'POST',
    body: {
      razorpayOrderId: result.razorpay_order_id,
      razorpayPaymentId: result.razorpay_payment_id,
      razorpaySignature: result.razorpay_signature,
    },
  });
}

/** Has the API ask Razorpay what happened to a payment (after a close, crash or lost reply). */
export function checkPayment(paymentId: string) {
  return apiRequest(`/payments/${paymentId}/check`, paymentDetailSchema, { method: 'POST' });
}

export function useMyPayments() {
  const signedIn = useSignedIn();
  return useQuery({
    queryKey: paymentKeys.mine,
    queryFn: ({ signal }) =>
      apiRequest(`/me/payments?pageSize=${String(MY_PAGE_SIZE)}`, paymentPageSchema, { signal }),
    select: (page) => page.items,
    enabled: signedIn,
  });
}

export function usePaymentDetail(id: string) {
  return useQuery({
    queryKey: paymentKeys.detail(id),
    queryFn: ({ signal }) => apiRequest(`/me/payments/${id}`, paymentDetailSchema, { signal }),
  });
}
