// Shared by razorpay.ts (native) and razorpay.web.ts.

/** What Razorpay Checkout hands back after a successful payment. */
export interface CheckoutSuccess {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
}

export type CheckoutResult =
  { kind: 'success'; data: CheckoutSuccess } | { kind: 'dismissed' } | { kind: 'unavailable' };
