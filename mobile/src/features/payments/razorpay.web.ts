import type { CheckoutResult } from '@/features/payments/checkoutTypes';
import type { Checkout } from '@/features/payments/schemas';

/** Payments are taken in the Android and iOS apps only. */
export function openCheckout(_checkout: Checkout): Promise<CheckoutResult> {
  return Promise.resolve({ kind: 'unavailable' });
}
