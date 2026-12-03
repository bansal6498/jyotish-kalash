import { create } from 'zustand';
import { exchangeFirebaseToken } from '@/features/auth/api';
import {
  firebaseSignOut,
  signInWithSmsCode,
  startPhoneVerification,
  type PhoneVerificationEvent,
} from '@/features/auth/phoneAuth';
import { useSession } from '@/stores/session';

export const RESEND_AFTER_SECONDS = 30;

type OtpStatus =
  | 'idle'
  | 'sending'
  /** SMS sent; Android may still read it automatically until 'timeout'. */
  | 'waitingForAutoRetrieval'
  | 'waitingForCode'
  | 'signingIn';

interface OtpFlowState {
  phone: string | null;
  verificationId: string | null;
  status: OtpStatus;
  error: unknown;
  resendAvailableAt: number;
  sendCode: (phoneE164: string, resend?: boolean) => Promise<void>;
  confirmCode: (code: string) => Promise<void>;
  /** After a successful sign-in: stop listening, keep the phone (the OTP screen is unmounting). */
  finish: () => void;
  reset: () => void;
}

let stopListening: (() => void) | null = null;

/** Firebase sign-in → Firebase ID token → our tokens (POST /auth/firebase). */
async function completeSignIn(verificationId: string, code: string) {
  const idToken = await signInWithSmsCode(verificationId, code);
  const result = await exchangeFirebaseToken(idToken);
  await useSession.getState().signIn(result.tokens, result.profileComplete);
  await firebaseSignOut().catch(() => undefined);
}

export const useOtpFlow = create<OtpFlowState>()((set, get) => ({
  phone: null,
  verificationId: null,
  status: 'idle',
  error: null,
  resendAvailableAt: 0,

  sendCode: (phoneE164, resend = false) =>
    new Promise<void>((resolve, reject) => {
      stopListening?.();
      set({ phone: phoneE164, status: 'sending', error: null });
      let settled = false;
      const settle = (error?: unknown) => {
        if (settled) return;
        settled = true;
        if (error === undefined) resolve();
        else reject(error instanceof Error ? error : new Error(String(error)));
      };

      const onEvent = (event: PhoneVerificationEvent) => {
        switch (event.type) {
          case 'codeSent':
            set({
              verificationId: event.verificationId,
              status: 'waitingForAutoRetrieval',
              resendAvailableAt: Date.now() + RESEND_AFTER_SECONDS * 1000,
            });
            settle();
            break;
          case 'timeout':
            if (get().status === 'waitingForAutoRetrieval') set({ status: 'waitingForCode' });
            break;
          case 'autoVerified':
            settle();
            set({ status: 'signingIn' });
            completeSignIn(event.verificationId, event.code ?? '')
              .then(() => get().finish())
              .catch((error: unknown) => set({ status: 'waitingForCode', error }));
            break;
          case 'error':
            set({ status: get().verificationId ? 'waitingForCode' : 'idle', error: event.error });
            settle(event.error ?? new Error('Phone verification failed'));
            break;
        }
      };

      startPhoneVerification(phoneE164, onEvent, resend)
        .then((stop) => {
          stopListening = stop;
        })
        .catch((error: unknown) => {
          set({ status: 'idle', error });
          settle(error);
        });
    }),

  confirmCode: async (code) => {
    const { verificationId } = get();
    if (!verificationId) return;
    set({ status: 'signingIn', error: null });
    try {
      await completeSignIn(verificationId, code);
      get().finish();
    } catch (error) {
      set({ status: 'waitingForCode', error });
      throw error;
    }
  },

  finish: () => {
    stopListening?.();
    stopListening = null;
    set({ verificationId: null, status: 'idle', error: null, resendAvailableAt: 0 });
  },

  reset: () => {
    stopListening?.();
    stopListening = null;
    set({ phone: null, verificationId: null, status: 'idle', error: null, resendAvailableAt: 0 });
  },
}));
