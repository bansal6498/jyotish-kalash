import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState } from 'react-native';
import { showToast } from '@/components/Toast';
import {
  checkPayment,
  createPayment,
  isPaid,
  paymentKeys,
  verifyPayment,
  type PaymentDetail,
  type PaymentPurpose,
} from '@/features/payments/api';
import { openCheckout } from '@/features/payments/razorpay';
import { ApiError } from '@/lib/api';
import { useSignedIn } from '@/stores/session';
import { usePendingPayment } from '@/stores/pendingPayment';

/**
 * - paid: the API has confirmed the payment.
 * - notCompleted: closed, cancelled or declined; nothing was taken. Safe to try again.
 * - pending: the app could not hear back (no network, slow UPI). The API settles it on its own;
 *   the app checks again on its next start.
 * - unavailable: this build has no Razorpay module (web, Expo Go, an old dev client).
 */
export type PaymentOutcome =
  | { kind: 'paid'; detail: PaymentDetail }
  | { kind: 'notCompleted' }
  | { kind: 'pending' }
  | { kind: 'unavailable' };

/** Forget a pending payment after this long; the server has refunded or dropped it by then. */
export const PENDING_MAX_AGE_MS = 48 * 60 * 60 * 1000;

const PURPOSE_KEYS: Record<PaymentPurpose, readonly string[]> = {
  consultation: ['consultations'],
  shopOrder: ['orders'],
  pooja: ['poojas'],
};

function useRefreshAfterPayment() {
  const queryClient = useQueryClient();
  return useCallback(
    (purposeType: PaymentPurpose) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: paymentKeys.all }),
        queryClient.invalidateQueries({ queryKey: PURPOSE_KEYS[purposeType] }),
      ]),
    [queryClient],
  );
}

/** What a close of Checkout really meant, according to our API. */
async function settleAfterClose(paymentId: string): Promise<PaymentOutcome> {
  try {
    const detail = await checkPayment(paymentId);
    if (isPaid(detail.payment.status)) return { kind: 'paid', detail };
    return detail.payment.status === 'authorized' ? { kind: 'pending' } : { kind: 'notCompleted' };
  } catch {
    return { kind: 'pending' };
  }
}

/**
 * Create order → Razorpay Checkout → verify on our API. Errors from creating the order (slot
 * gone, already paid, payments off) are thrown for the caller to show.
 */
export function usePayment(purposeType: PaymentPurpose) {
  const [paying, setPaying] = useState(false);
  const refresh = useRefreshAfterPayment();
  const start = usePendingPayment((s) => s.start);
  const finish = usePendingPayment((s) => s.finish);

  const pay = useCallback(
    async (purposeId: string): Promise<PaymentOutcome> => {
      setPaying(true);
      try {
        const checkout = await createPayment(purposeType, purposeId);
        start({ paymentId: checkout.paymentId, purposeType, purposeId, startedAt: Date.now() });

        const result = await openCheckout(checkout);
        let outcome: PaymentOutcome;
        if (result.kind === 'unavailable') {
          outcome = result;
        } else if (result.kind === 'success') {
          try {
            outcome = { kind: 'paid', detail: await verifyPayment(result.data) };
          } catch (error) {
            // A bad signature is not a payment; anything else (network) may still be one.
            outcome =
              error instanceof ApiError && error.status === 400
                ? await settleAfterClose(checkout.paymentId)
                : { kind: 'pending' };
          }
        } else {
          outcome = await settleAfterClose(checkout.paymentId);
        }

        finish(outcome.kind === 'pending');
        await refresh(purposeType);
        return outcome;
      } finally {
        setPaying(false);
      }
    },
    [purposeType, refresh, start, finish],
  );

  return { pay, paying };
}

/**
 * On start and whenever the app comes back to the front, asks the API about a payment whose
 * result the app never saw (killed during Checkout, network lost before verify).
 */
export function usePendingPaymentRecheck() {
  const { t } = useTranslation();
  const signedIn = useSignedIn();
  const refresh = useRefreshAfterPayment();
  const running = useRef(false);
  // Re-runs once the stored value has loaded from disk.
  const pendingId = usePendingPayment((s) => s.pending?.paymentId);

  const recheck = useCallback(async () => {
    const { pending, inFlight, clear } = usePendingPayment.getState();
    if (!pending || inFlight || running.current) return;
    if (Date.now() - pending.startedAt > PENDING_MAX_AGE_MS) {
      clear();
      return;
    }
    running.current = true;
    try {
      const detail = await checkPayment(pending.paymentId);
      if (isPaid(detail.payment.status)) {
        clear();
        showToast(t('payments.recheckPaid'));
        await refresh(pending.purposeType);
      } else if (detail.payment.status === 'failed') {
        clear();
        await refresh(pending.purposeType);
      }
    } catch (error) {
      // Not ours any more (other account, deleted): stop asking.
      if (error instanceof ApiError && (error.status === 404 || error.status === 403)) clear();
    } finally {
      running.current = false;
    }
  }, [t, refresh]);

  useEffect(() => {
    if (!signedIn || !pendingId) return;
    void recheck();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void recheck();
    });
    return () => subscription.remove();
  }, [signedIn, pendingId, recheck]);
}
