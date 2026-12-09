import type { Checkout } from '@/features/payments/schemas';
import type { CheckoutResult, CheckoutSuccess } from '@/features/payments/checkoutTypes';
import { colors } from '@/theme';

interface RazorpayModule {
  open: (options: Record<string, unknown>) => Promise<unknown>;
}

/** Only checks that the success payload has the three fields the API needs. */
function isSuccess(value: unknown): value is CheckoutSuccess {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.razorpay_payment_id === 'string' &&
    typeof v.razorpay_order_id === 'string' &&
    typeof v.razorpay_signature === 'string'
  );
}

/**
 * Opens Razorpay Checkout for an order made by our API. The module is loaded on first use, so
 * a build without it (Expo Go, an old dev client) shows a message instead of crashing at start.
 * Any error or close counts as "dismissed": the caller asks our API what really happened.
 */
export async function openCheckout(checkout: Checkout): Promise<CheckoutResult> {
  let module: RazorpayModule;
  try {
    module = (await import('react-native-razorpay')).default as RazorpayModule;
  } catch {
    return { kind: 'unavailable' };
  }
  try {
    const data: unknown = await module.open({
      key: checkout.keyId,
      order_id: checkout.orderId,
      amount: checkout.amountPaise,
      currency: checkout.currency,
      name: checkout.name,
      description: checkout.description,
      prefill: {
        name: checkout.prefill.name ?? undefined,
        email: checkout.prefill.email ?? undefined,
        contact: checkout.prefill.contact,
      },
      theme: { color: colors.navy },
    });
    return isSuccess(data) ? { kind: 'success', data } : { kind: 'dismissed' };
  } catch {
    return { kind: 'dismissed' };
  }
}
