import { env } from '@/lib/env';
import { session, type AuthTokens } from '@/lib/session';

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

/** The request never got an HTTP response (offline, DNS, CORS). */
export class NetworkError extends Error {
  constructor() {
    super('Network request failed');
    this.name = 'NetworkError';
  }
}

// Refresh this long before the access token expires, to avoid racing the clock.
const EXPIRY_SKEW_MS = 30_000;

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  /** JSON body, or FormData for uploads. */
  body?: unknown;
  /** Send the access token (default true). */
  auth?: boolean;
  signal?: AbortSignal;
}

async function send(path: string, options: RequestOptions, accessToken?: string) {
  const headers: Record<string, string> = { Accept: 'application/json' };
  const isForm = options.body instanceof FormData;
  if (options.body !== undefined && !isForm) headers['Content-Type'] = 'application/json';
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

  let body: BodyInit | undefined;
  if (options.body instanceof FormData) body = options.body;
  else if (options.body !== undefined) body = JSON.stringify(options.body);

  try {
    return await fetch(`${env.apiBaseUrl}${API_PREFIX}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body,
      signal: options.signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new NetworkError();
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

async function toApiError(response: Response): Promise<ApiError> {
  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    // not JSON
  }
  if (!isRecord(body)) return new ApiError(response.status, `HTTP ${String(response.status)}`);

  const title = typeof body.title === 'string' ? body.title : `HTTP ${String(response.status)}`;
  const code = typeof body.code === 'string' ? body.code : undefined;
  const fieldErrors: Record<string, string[]> = {};
  if (isRecord(body.errors)) {
    for (const [field, messages] of Object.entries(body.errors)) {
      if (Array.isArray(messages)) {
        fieldErrors[field] = messages.filter((m): m is string => typeof m === 'string');
      }
    }
  }
  return new ApiError(response.status, title, code, fieldErrors, body);
}

let refreshing: Promise<string> | null = null;

/** Exchanges the refresh token for new tokens. Concurrent callers share one request (refresh tokens are single use). */
function refreshAccessToken(): Promise<string> {
  refreshing ??= (async () => {
    const refreshToken = session.refreshToken();
    if (!refreshToken) throw new ApiError(401, 'Not signed in', 'session_expired');

    const response = await send('/admin/auth/refresh', {
      method: 'POST',
      body: { refreshToken },
      auth: false,
    });
    if (!response.ok) {
      const error = await toApiError(response);
      // 4xx: the token is revoked/expired/reused — sign out. 5xx: keep the session and let the caller retry.
      if (response.status < 500) session.end();
      throw error;
    }
    const tokens = (await response.json()) as AuthTokens;
    session.setTokens(tokens);
    return tokens.accessToken;
  })().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

async function validAccessToken(): Promise<string> {
  const token = session.accessToken();
  if (token && token.expiresAt - EXPIRY_SKEW_MS > Date.now()) return token.value;
  return refreshAccessToken();
}

async function authorizedResponse(path: string, options: RequestOptions): Promise<Response> {
  const auth = options.auth ?? true;
  let response = await send(path, options, auth ? await validAccessToken() : undefined);

  // The access token may have been revoked or the clock may be off: refresh once and retry.
  if (auth && response.status === 401) {
    response = await send(path, options, await refreshAccessToken());
  }

  if (response.status === 401 && auth) session.end();
  if (!response.ok) throw await toApiError(response);
  return response;
}

/** Calls our API. Adds the access token (refreshing it when needed) and turns error responses into {@link ApiError}. */
export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const response = await authorizedResponse(path, options);
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

/** Like {@link apiRequest} for endpoints that return text, e.g. a printable HTML page. */
export async function apiText(path: string, options: RequestOptions = {}): Promise<string> {
  const response = await authorizedResponse(path, options);
  return response.text();
}
