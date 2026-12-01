import { z } from 'zod';
import { apiRequest } from '@/lib/api';
import { authTokensSchema } from '@/lib/tokenStore';

const firebaseLoginResponseSchema = z.object({
  tokens: authTokensSchema,
  isNewUser: z.boolean(),
  profileComplete: z.boolean(),
});
export type FirebaseLoginResponse = z.infer<typeof firebaseLoginResponseSchema>;

/** Exchanges a Firebase ID token for our access + refresh tokens. */
export function exchangeFirebaseToken(idToken: string): Promise<FirebaseLoginResponse> {
  return apiRequest('/auth/firebase', firebaseLoginResponseSchema, {
    method: 'POST',
    auth: false,
    body: { idToken },
  });
}
