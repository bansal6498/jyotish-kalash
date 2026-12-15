import { z } from 'zod';
import { secureStorage } from '@/lib/secureStorage';

const STORAGE_KEY = 'auth.session';

export const authTokensSchema = z.object({
  accessToken: z.string().min(1),
  accessTokenExpiresAt: z.string(),
  refreshToken: z.string().min(1),
  refreshTokenExpiresAt: z.string(),
});
export type AuthTokens = z.infer<typeof authTokensSchema>;

const storedSessionSchema = z.object({
  tokens: authTokensSchema,
  profileComplete: z.boolean(),
});
export type StoredSession = z.infer<typeof storedSessionSchema>;

// Tokens live only in expo-secure-store (Android Keystore / iOS Keychain), cached in memory.
// On the web they fall back to localStorage; see secureStorage.web.ts for the trade-off.
let cache: StoredSession | null = null;

export const tokenStore = {
  async load(): Promise<StoredSession | null> {
    const raw = await secureStorage.getItem(STORAGE_KEY);
    if (!raw) {
      cache = null;
      return null;
    }
    try {
      const parsed = storedSessionSchema.safeParse(JSON.parse(raw));
      cache = parsed.success ? parsed.data : null;
    } catch {
      cache = null;
    }
    if (!cache) await secureStorage.removeItem(STORAGE_KEY);
    return cache;
  },

  current(): StoredSession | null {
    return cache;
  },

  async save(session: StoredSession): Promise<void> {
    cache = session;
    await secureStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  },

  async setTokens(tokens: AuthTokens): Promise<void> {
    await this.save({ tokens, profileComplete: cache?.profileComplete ?? false });
  },

  async clear(): Promise<void> {
    cache = null;
    await secureStorage.removeItem(STORAGE_KEY);
  },
};
