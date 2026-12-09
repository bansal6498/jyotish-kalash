import {
  PhoneAuthUnavailableError,
  type PhoneVerificationEvent,
} from '@/features/auth/phoneAuthShared';
import { env } from '@/lib/env';

export {
  firebaseErrorCode,
  PhoneAuthUnavailableError,
  type PhoneVerificationEvent,
} from '@/features/auth/phoneAuthShared';

// React Native Firebase (modular API, v22+). Native code: works only in a development or
// release build that was prebuilt with google-services.json, never in Expo Go. The module is
// imported lazily so the rest of the app still runs in builds without Firebase.
type FirebaseAuthModule = typeof import('@react-native-firebase/auth');

async function firebaseAuth(): Promise<FirebaseAuthModule> {
  if (!env.firebaseConfigured) throw new PhoneAuthUnavailableError();
  try {
    return await import('@react-native-firebase/auth');
  } catch {
    throw new PhoneAuthUnavailableError();
  }
}

// How long Android waits for the SMS to be read automatically.
const AUTO_VERIFY_TIMEOUT_SECONDS = 60;

/**
 * Sends the OTP SMS. Events arrive through `onEvent`; on Android the code may be read from the
 * SMS automatically ('autoVerified'). Call again with `forceResend` to resend.
 * Returns a function that stops forwarding events (e.g. when the screen unmounts).
 */
export async function startPhoneVerification(
  phoneE164: string,
  onEvent: (event: PhoneVerificationEvent) => void,
  forceResend = false,
): Promise<() => void> {
  const { getAuth, verifyPhoneNumber } = await firebaseAuth();
  let active = true;
  const emit = (event: PhoneVerificationEvent) => {
    if (active) onEvent(event);
  };

  verifyPhoneNumber(getAuth(), phoneE164, AUTO_VERIFY_TIMEOUT_SECONDS, forceResend).on(
    'state_changed',
    (snapshot) => {
      switch (snapshot.state) {
        case 'sent':
          emit({ type: 'codeSent', verificationId: snapshot.verificationId });
          break;
        case 'verified':
          emit({
            type: 'autoVerified',
            verificationId: snapshot.verificationId,
            code: snapshot.code,
          });
          break;
        case 'timeout':
          emit({ type: 'timeout', verificationId: snapshot.verificationId });
          break;
        case 'error':
          emit({ type: 'error', error: snapshot.error });
          break;
      }
    },
  );

  return () => {
    active = false;
  };
}

/**
 * Signs in to Firebase with the verification id + code and returns a fresh Firebase ID token for
 * POST /auth/firebase. For instant verification on Android the verification id can be null and
 * the code empty: the native module then uses the credential it cached.
 */
export async function signInWithSmsCode(verificationId: string, code: string): Promise<string> {
  const { getAuth, getIdToken, PhoneAuthProvider, signInWithCredential } = await firebaseAuth();
  const credential = PhoneAuthProvider.credential(verificationId, code);
  const { user } = await signInWithCredential(getAuth(), credential);
  return getIdToken(user, true);
}

/** Our API issues its own tokens, so the Firebase session is not needed after the exchange. */
export async function firebaseSignOut(): Promise<void> {
  if (!env.firebaseConfigured) return;
  const { getAuth, signOut } = await firebaseAuth();
  if (getAuth().currentUser) await signOut(getAuth());
}
