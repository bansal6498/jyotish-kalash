import { z } from 'zod';
import { apiRequest, NetworkError, onSessionEnded, SessionExpiredError } from '@/lib/api';
import { tokenStore, type AuthTokens } from '@/lib/tokenStore';

jest.mock('@/lib/env', () => ({
  env: { apiUrl: 'http://api.test', appEnv: 'development', firebaseConfigured: false },
}));

const mockSecure = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  getItemAsync: (k: string) => Promise.resolve(mockSecure.get(k) ?? null),
  setItemAsync: (k: string, v: string) => Promise.resolve(void mockSecure.set(k, v)),
  deleteItemAsync: (k: string) => Promise.resolve(void mockSecure.delete(k)),
}));

const inMinutes = (m: number) => new Date(Date.now() + m * 60_000).toISOString();
const tokens = (n: number, accessMinutes = 15): AuthTokens => ({
  accessToken: `access-${String(n)}`,
  accessTokenExpiresAt: inMinutes(accessMinutes),
  refreshToken: `refresh-${String(n)}`,
  refreshTokenExpiresAt: inMinutes(60 * 24 * 30),
});

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const fetchMock = jest.fn<Promise<Response>, [string, RequestInit]>();
global.fetch = fetchMock as unknown as typeof fetch;

const okSchema = z.object({ ok: z.boolean() });
const authHeader = (call: number) =>
  (fetchMock.mock.calls[call]?.[1].headers as Record<string, string>).Authorization;

beforeEach(async () => {
  fetchMock.mockReset();
  mockSecure.clear();
  await tokenStore.save({ tokens: tokens(1), profileComplete: true });
});

describe('apiRequest', () => {
  it('sends the access token', async () => {
    fetchMock.mockResolvedValueOnce(json(200, { ok: true }));
    await expect(apiRequest('/me', okSchema)).resolves.toEqual({ ok: true });
    expect(fetchMock.mock.calls[0]?.[0]).toBe('http://api.test/api/v1/me');
    expect(authHeader(0)).toBe('Bearer access-1');
  });

  it('refreshes silently on 401 and retries once', async () => {
    fetchMock
      .mockResolvedValueOnce(json(401, { code: 'unauthorized' }))
      .mockResolvedValueOnce(json(200, tokens(2)))
      .mockResolvedValueOnce(json(200, { ok: true }));

    await expect(apiRequest('/me', okSchema)).resolves.toEqual({ ok: true });
    expect(fetchMock.mock.calls[1]?.[0]).toBe('http://api.test/api/v1/auth/refresh');
    expect(JSON.parse(fetchMock.mock.calls[1]?.[1].body as string)).toEqual({
      refreshToken: 'refresh-1',
    });
    expect(authHeader(2)).toBe('Bearer access-2');
    expect(tokenStore.current()?.tokens.refreshToken).toBe('refresh-2');
    expect(tokenStore.current()?.profileComplete).toBe(true);
  });

  it('refreshes before the call when the access token is about to expire (after app restart)', async () => {
    await tokenStore.save({ tokens: tokens(1, -5), profileComplete: true });
    fetchMock
      .mockResolvedValueOnce(json(200, tokens(2)))
      .mockResolvedValueOnce(json(200, { ok: true }));

    await apiRequest('/me', okSchema);
    expect(fetchMock.mock.calls[0]?.[0]).toBe('http://api.test/api/v1/auth/refresh');
    expect(authHeader(1)).toBe('Bearer access-2');
  });

  it('shares one refresh between concurrent requests (refresh tokens are single use)', async () => {
    await tokenStore.save({ tokens: tokens(1, -5), profileComplete: true });
    fetchMock.mockImplementation((url) =>
      Promise.resolve(
        url.endsWith('/auth/refresh') ? json(200, tokens(2)) : json(200, { ok: true }),
      ),
    );

    await Promise.all([
      apiRequest('/a', okSchema),
      apiRequest('/b', okSchema),
      apiRequest('/c', okSchema),
    ]);
    expect(fetchMock.mock.calls.filter(([url]) => url.endsWith('/auth/refresh'))).toHaveLength(1);
  });

  it('ends the session when the refresh token is rejected', async () => {
    const ended = jest.fn();
    const unsubscribe = onSessionEnded(ended);
    fetchMock
      .mockResolvedValueOnce(json(401, {}))
      .mockResolvedValueOnce(json(401, { code: 'auth.invalid_refresh_token' }));

    await expect(apiRequest('/me', okSchema)).rejects.toBeInstanceOf(SessionExpiredError);
    expect(ended).toHaveBeenCalledTimes(1);
    expect(tokenStore.current()).toBeNull();
    expect(mockSecure.size).toBe(0);
    unsubscribe();
  });

  it('keeps the session when the refresh fails because the device is offline', async () => {
    fetchMock
      .mockResolvedValueOnce(json(401, {}))
      .mockRejectedValueOnce(new TypeError('Network request failed'));

    await expect(apiRequest('/me', okSchema)).rejects.toBeInstanceOf(NetworkError);
    expect(tokenStore.current()?.tokens.refreshToken).toBe('refresh-1');
  });

  it('turns problem details into ApiError with field errors', async () => {
    fetchMock.mockResolvedValueOnce(
      json(400, {
        title: 'Validation failed',
        code: 'validation_failed',
        errors: { pincode: ['Pincode must be 6 digits.'] },
      }),
    );
    await expect(
      apiRequest('/me/addresses', okSchema, { method: 'POST', body: {} }),
    ).rejects.toMatchObject({
      status: 400,
      code: 'validation_failed',
      fieldErrors: { pincode: ['Pincode must be 6 digits.'] },
    });
  });
});
