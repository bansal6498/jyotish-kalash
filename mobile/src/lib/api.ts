import type { z } from 'zod';
import { env } from '@/lib/env';
import { authTokensSchema, tokenStore, type AuthTokens } from '@/lib/tokenStore';

export const API_PREFIX = '/api/v1';

/** An HTTP error response from our API (RFC 7807 problem details). */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string | undefined;
  readonly fieldErrors: Record<string, string[]>;
  /** The whole problem body, for errors that carry extra fields (e.g. account.open_items). */
  readonly problem: Record<string, unknown>;

  constructor(
    status: number,
    message: string,
    code?: string,
    fieldErrors: Record<string, string[]> = {},
    problem: Record<string, unknown> = {},
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.fieldErrors = fieldErrors;
    this.problem = problem;
  }
}

/** The request never got an HTTP response (offline, DNS, timeout). */
export class NetworkError extends Error {
  constructor(message = 'Network request failed') {
    super(message);
    this.name = 'NetworkError';
  }
}

/** The refresh token was rejected; the user must log in again. */
export class SessionExpiredError extends ApiError {
  constructor() {
    super(401, 'Session expired', 'session_expired');
    this.name = 'SessionExpiredError';
  }
}

type SessionEndedListener = () => void;
const sessionEndedListeners = new Set<SessionEndedListener>();

/** Called when a refresh fails for good (token revoked/expired/blocked). */
export function onSessionEnded(listener: SessionEndedListener): () => void {
  sessionEndedListeners.add(listener);
  return () => sessionEndedListeners.delete(listener);
}

// Refresh this long before the access token expires, to avoid racing the clock.
const EXPIRY_SKEW_MS = 30_000;
const REQUEST_TIMEOUT_MS = 20_000;

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  /** JSON-encoded, except FormData which is sent as multipart. */
  body?: unknown;
  /**
   * Send the access token (default true). 'optional': send it when logged in, else call without
   * one (endpoints open to guests).
   */
  auth?: boolean | 'optional';
  signal?: AbortSignal;
  /** Response type to ask for (default JSON). */
  accept?: string;
}

async function send(path: string, options: RequestOptions, accessToken?: string) {
  const headers: Record<string, string> = { Accept: options.accept ?? 'application/json' };
  const isForm = typeof FormData !== 'undefined' && options.body instanceof FormData;
  // FormData: leave Content-Type unset so fetch adds the multipart boundary.
  if (options.body !== undefined && !isForm) headers['Content-Type'] = 'application/json';
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

  // AbortSignal.timeout/any are not available in every React Native runtime; combine by hand.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  const forwardAbort = () => controller.abort();
  options.signal?.addEventListener('abort', forwardAbort);

  try {
    return await fetch(`${env.apiUrl}${API_PREFIX}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body:
        options.body === undefined
          ? undefined
          : isForm
            ? (options.body as FormData)
            : JSON.stringify(options.body),
      signal: controller.signal,
    });
  } catch (error) {
    // Caller-initiated aborts (e.g. TanStack Query cancelling) must stay AbortErrors.
    if (options.signal?.aborted) throw error;
    throw new NetworkError(error instanceof Error ? error.message : undefined);
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener('abort', forwardAbort);
  }
}

async function toApiError(response: Response): Promise<ApiError> {
  let title = `HTTP ${String(response.status)}`;
  let code: string | undefined;
  const fieldErrors: Record<string, string[]> = {};
  let problem: Record<string, unknown> = {};
  try {
    const body: unknown = await response.json();
    if (typeof body === 'object' && body !== null) {
      problem = body as Record<string, unknown>;
      if (typeof problem.title === 'string') title = problem.title;
      if (typeof problem.code === 'string') code = problem.code;
      if (typeof problem.errors === 'object' && problem.errors !== null) {
        for (const [field, messages] of Object.entries(problem.errors)) {
          if (Array.isArray(messages)) {
            fieldErrors[field] = messages.filter((m): m is string => typeof m === 'string');
          }
        }
      }
    }
  } catch {
    // Not JSON; keep the status-based message.
  }
  return new ApiError(response.status, title, code, fieldErrors, problem);
}

let refreshInFlight: Promise<AuthTokens> | null = null;

async function endSession(): Promise<never> {
  await tokenStore.clear();
  sessionEndedListeners.forEach((listener) => listener());
  throw new SessionExpiredError();
}

async function doRefresh(): Promise<AuthTokens> {
  const session = tokenStore.current();
  if (!session) return endSession();

  const response = await send('/auth/refresh', {
    method: 'POST',
    auth: false,
    body: { refreshToken: session.tokens.refreshToken },
  });

  if (response.ok) {
    const tokens = authTokensSchema.parse(await response.json());
    await tokenStore.setTokens(tokens);
    return tokens;
  }
  // 400/401/403: the refresh token is invalid, expired, reused or the user is blocked.
  if (response.status >= 400 && response.status < 500 && response.status !== 429) {
    return endSession();
  }
  throw await toApiError(response);
}

/** Rotates the refresh token. Concurrent callers share one request (tokens are single use). */
export function refreshTokens(): Promise<AuthTokens> {
  refreshInFlight ??= doRefresh().finally(() => {
    refreshInFlight = null;
  });
  return refreshInFlight;
}

async function validAccessToken(): Promise<string> {
  const session = tokenStore.current();
  if (!session) return endSession();
  const expiresAt = Date.parse(session.tokens.accessTokenExpiresAt);
  if (Number.isNaN(expiresAt) || expiresAt - Date.now() < EXPIRY_SKEW_MS) {
    return (await refreshTokens()).accessToken;
  }
  return session.tokens.accessToken;
}

/**
 * Calls our API. Adds the access token, refreshes it when it is about to expire or when the
 * API answers 401 (once), and validates the JSON body with `schema`.
 */
export async function apiRequest<T>(
  path: string,
  schema: z.ZodType<T> | null,
  options: RequestOptions = {},
): Promise<T> {
  const auth = options.auth ?? true;
  const useAuth = auth === 'optional' ? tokenStore.current() !== null : auth;
  let response = await send(path, options, useAuth ? await validAccessToken() : undefined);

  if (response.status === 401 && useAuth) {
    const tokens = await refreshTokens();
    response = await send(path, options, tokens.accessToken);
  }

  if (!response.ok) throw await toApiError(response);
  if (schema === null || response.status === 204) return undefined as T;
  return schema.parse(await response.json());
}

/** Like apiRequest, for an endpoint that answers with text (e.g. an HTML invoice). */
export async function apiText(path: string, accept: string): Promise<string> {
  let response = await send(path, { accept }, await validAccessToken());
  if (response.status === 401) {
    const tokens = await refreshTokens();
    response = await send(path, { accept }, tokens.accessToken);
  }
  if (!response.ok) throw await toApiError(response);
  return response.text();
}
