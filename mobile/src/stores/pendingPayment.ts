import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { PaymentPurpose } from '@/features/payments/schemas';

export interface PendingPayment {
  paymentId: string;
  purposeType: PaymentPurpose;
  purposeId: string;
  /** Epoch ms when Checkout was opened. */
  startedAt: number;
}

interface PendingPaymentState {
  /** The last payment opened in Checkout whose result the app has not seen yet. */
  pending: PendingPayment | null;
  /** True while Checkout is open in this app session (the launch check then waits). */
  inFlight: boolean;
  start: (pending: PendingPayment) => void;
  finish: (keep: boolean) => void;
  clear: () => void;
}

/** Only ids are kept (no amounts or card details), so plain storage is fine. */
export const usePendingPayment = create<PendingPaymentState>()(
  persist(
    (set) => ({
      pending: null,
      inFlight: false,
      start: (pending) => set({ pending, inFlight: true }),
      finish: (keep) => set((s) => ({ inFlight: false, pending: keep ? s.pending : null })),
      clear: () => set({ pending: null }),
    }),
    {
      name: 'pending-payment',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ pending }) => ({ pending }),
    },
  ),
);
