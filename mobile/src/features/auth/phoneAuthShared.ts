// Shared by the native (phoneAuth.ts) and web (phoneAuth.web.ts) phone-auth implementations, so
// screens and otpFlow see the same types and errors on every platform.

export class PhoneAuthUnavailableError extends Error {
  constructor() {
    super('Firebase phone auth is not available in this build');
    this.name = 'PhoneAuthUnavailableError';
  }
}

export type PhoneVerificationEvent =
  | { type: 'codeSent'; verificationId: string }
  /** Android verified the number itself (SMS auto-retrieval or instant verification). */
  | { type: 'autoVerified'; verificationId: string; code: string | null }
  /** Auto-retrieval gave up (or there is none, as on iOS web); the user types the code. */
  | { type: 'timeout'; verificationId: string }
  | { type: 'error'; error: unknown };

/** Firebase error code (e.g. 'auth/invalid-verification-code'), if any. */
export function firebaseErrorCode(error: unknown): string | undefined {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const { code } = error as { code: unknown };
    if (typeof code === 'string') return code.startsWith('auth/') ? code : `auth/${code}`;
  }
  return undefined;
}
