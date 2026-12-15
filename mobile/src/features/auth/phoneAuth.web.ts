import { getApps, initializeApp } from 'firebase/app';
import {
  inMemoryPersistence,
  initializeAuth,
  PhoneAuthProvider,
  RecaptchaVerifier,
  signInWithCredential,
  signInWithPhoneNumber,
  signOut,
  type Auth,
} from 'firebase/auth';
import {
  PhoneAuthUnavailableError,
  type PhoneVerificationEvent,
} from '@/features/auth/phoneAuthShared';
import { firebaseWebConfig } from '@/lib/firebaseWebConfig';

export {
  firebaseErrorCode,
  PhoneAuthUnavailableError,
  type PhoneVerificationEvent,
} from '@/features/auth/phoneAuthShared';

// Web: Firebase JS SDK phone auth with an invisible reCAPTCHA. Same exports as phoneAuth.ts, so
// otpFlow and the screens do not change. There is no SMS auto-retrieval on the web.

const RECAPTCHA_CONTAINER_ID = 'firebase-recaptcha';

let auth: Auth | null = null;
let verifier: RecaptchaVerifier | null = null;

function firebaseAuth(): Auth {
  if (auth) return auth;
  const config = firebaseWebConfig();
  if (!config) throw new PhoneAuthUnavailableError();
  const app = getApps()[0] ?? initializeApp(config);
  // In memory only: our API issues its own tokens and the Firebase session is signed out right
  // after the exchange, so nothing of Firebase's needs to survive a reload.
  auth = initializeAuth(app, { persistence: inMemoryPersistence });
  auth.useDeviceLanguage();
  return auth;
}

/** The invisible reCAPTCHA needs a DOM node; it lives outside the React tree. */
function recaptchaContainer(): HTMLElement {
  const existing = document.getElementById(RECAPTCHA_CONTAINER_ID);
  if (existing) return existing;
  const element = document.createElement('div');
  element.id = RECAPTCHA_CONTAINER_ID;
  document.body.appendChild(element);
  return element;
}

/** A fresh verifier for every send: a solved reCAPTCHA token can be used only once. */
function freshVerifier(instance: Auth): RecaptchaVerifier {
  verifier?.clear();
  verifier = new RecaptchaVerifier(instance, recaptchaContainer(), { size: 'invisible' });
  return verifier;
}

/**
 * Sends the OTP SMS. Emits 'codeSent' and then 'timeout' straight away, because the web has no
 * auto-retrieval and the user always types the code. `forceResend` needs nothing extra here: every
 * call sends a new SMS.
 */
export async function startPhoneVerification(
  phoneE164: string,
  onEvent: (event: PhoneVerificationEvent) => void,
  _forceResend = false,
): Promise<() => void> {
  const instance = firebaseAuth();
  let active = true;
  const emit = (event: PhoneVerificationEvent) => {
    if (active) onEvent(event);
  };

  signInWithPhoneNumber(instance, phoneE164, freshVerifier(instance))
    .then(({ verificationId }) => {
      emit({ type: 'codeSent', verificationId });
      emit({ type: 'timeout', verificationId });
    })
    .catch((error: unknown) => {
      verifier?.clear();
      verifier = null;
      emit({ type: 'error', error });
    });

  return () => {
    active = false;
  };
}

/** Signs in to Firebase with the verification id + code and returns a fresh Firebase ID token. */
export async function signInWithSmsCode(verificationId: string, code: string): Promise<string> {
  const credential = PhoneAuthProvider.credential(verificationId, code);
  const { user } = await signInWithCredential(firebaseAuth(), credential);
  return user.getIdToken(true);
}

/** Our API issues its own tokens, so the Firebase session is not needed after the exchange. */
export async function firebaseSignOut(): Promise<void> {
  if (!auth?.currentUser) return;
  await signOut(auth);
}
