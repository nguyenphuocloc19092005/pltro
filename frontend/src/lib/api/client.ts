/**
 * Fetch wrapper for the NestJS API.
 *  - Access token lives in memory only (not localStorage) to limit XSS exposure.
 *  - Refresh token is an httpOnly cookie set by the backend; sent with `credentials: 'include'`.
 *  - A 401 triggers one refresh + retry. Refreshes are single-flight: concurrent callers share one
 *    request, otherwise the backend would see the same refresh token twice and revoke every session.
 */

export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001').replace(/\/+$/, '');

/**
 * Production (Vercel + Render): /api/auth/* goes through the Next.js rewrite in next.config.ts, i.e. the
 * frontend's own origin, so the httpOnly refresh cookie is first-party and is not blocked by browsers
 * that reject third-party cookies (Safari, iOS). Every other call uses Bearer tokens and goes to Render directly.
 */
export const AUTH_URL = process.env.NEXT_PUBLIC_AUTH_PROXY === 'true' ? '' : API_URL;

const NO_REFRESH_PATHS = [
  '/api/auth/login',
  '/api/auth/register',
  '/api/auth/refresh',
  '/api/auth/logout',
  '/api/auth/forgot-password',
  '/api/auth/reset-password',
  '/api/auth/change-password',
];

function baseUrlFor(path: string): string {
  return path.startsWith('/api/auth/') ? AUTH_URL : API_URL;
}

export type UserRole = 'TENANT' | 'LANDLORD' | 'ADMIN';

export interface AuthUser {
  id: number;
  email: string;
  fullName: string;
  phone: string | null;
  avatarUrl: string | null;
  role: UserRole;
}

export interface AuthResponse {
  accessToken: string;
  user: AuthUser;
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    /** Field-level messages from class-validator, if any. */
    public readonly details: string[] = [],
    /** Raw JSON body, for endpoints that return structured errors (e.g. per-row billing errors). */
    public readonly body: unknown = null,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

let accessToken: string | null = null;
let refreshInFlight: Promise<AuthResponse | null> | null = null;
let sessionExpiredHandler: (() => void) | null = null;

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

export function getAccessToken(): string | null {
  return accessToken;
}

/** AuthProvider registers this to switch the UI to "guest" when the session can no longer be refreshed. */
export function onSessionExpired(handler: (() => void) | null): void {
  sessionExpiredHandler = handler;
}

async function toApiError(response: Response): Promise<ApiError> {
  let message = `Yêu cầu thất bại (HTTP ${response.status})`;
  let details: string[] = [];
  let body: unknown = null;
  try {
    body = await response.json();
    if (typeof body === 'object' && body !== null) {
      const raw = (body as Record<string, unknown>)['message'];
      if (typeof raw === 'string') {
        message = raw;
      } else if (Array.isArray(raw)) {
        details = raw.filter((item): item is string => typeof item === 'string');
        message = details[0] ?? message;
      }
    }
  } catch {
    // Body is not JSON: keep the generic message.
  }
  if (response.status >= 500) {
    message = 'Máy chủ đang gặp sự cố, vui lòng thử lại sau.';
  }
  return new ApiError(response.status, message, details, body);
}

/** Exchanges the refresh cookie for a new access token. Returns null when there is no valid session. */
export function refreshSession(): Promise<AuthResponse | null> {
  if (refreshInFlight === null) {
    refreshInFlight = (async () => {
      try {
        const response = await fetch(`${AUTH_URL}/api/auth/refresh`, { method: 'POST', credentials: 'include' });
        if (!response.ok) {
          accessToken = null;
          return null;
        }
        const data = (await response.json()) as AuthResponse;
        accessToken = data.accessToken;
        return data;
      } catch {
        accessToken = null;
        return null;
      } finally {
        refreshInFlight = null;
      }
    })();
  }
  return refreshInFlight;
}

interface ApiFetchOptions extends Omit<RequestInit, 'body'> {
  /** Plain object is JSON-encoded. */
  json?: unknown;
  /** Multipart upload; the browser sets the boundary header itself. */
  formData?: FormData;
}

export async function apiFetch<T>(path: string, options: ApiFetchOptions = {}, isRetry = false): Promise<T> {
  const { json, formData, headers, ...init } = options;
  const requestHeaders = new Headers(headers);
  if (json !== undefined) {
    requestHeaders.set('Content-Type', 'application/json');
  }
  if (accessToken !== null) {
    requestHeaders.set('Authorization', `Bearer ${accessToken}`);
  }

  let response: Response;
  try {
    response = await fetch(`${baseUrlFor(path)}${path}`, {
      ...init,
      headers: requestHeaders,
      body: json !== undefined ? JSON.stringify(json) : formData,
      credentials: 'include',
    });
  } catch {
    throw new ApiError(0, 'Không kết nối được máy chủ. Kiểm tra backend đã chạy chưa.');
  }

  // Credential endpoints answer 401 for wrong passwords: never treat that as an expired access token.
  const isCredentialEndpoint = NO_REFRESH_PATHS.some((prefix) => path.startsWith(prefix));
  if (response.status === 401 && !isRetry && !isCredentialEndpoint && accessToken !== null) {
    const refreshed = await refreshSession();
    if (refreshed !== null) {
      return apiFetch<T>(path, options, true);
    }
    sessionExpiredHandler?.();
  }

  if (!response.ok) {
    throw await toApiError(response);
  }
  // 202/204 or any empty body (e.g. a void Nest handler) must not be parsed as JSON.
  const text = await response.text();
  if (text.length === 0) {
    return undefined as T;
  }
  const data: unknown = JSON.parse(text);
  return data as T;
}

/** Authenticated binary download (e.g. invoice PDF), with the same refresh-and-retry behaviour as apiFetch. */
export async function apiFetchBlob(path: string, isRetry = false): Promise<Blob> {
  const headers = new Headers();
  if (accessToken !== null) {
    headers.set('Authorization', `Bearer ${accessToken}`);
  }
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, { headers, credentials: 'include' });
  } catch {
    throw new ApiError(0, 'Không kết nối được máy chủ. Kiểm tra backend đã chạy chưa.');
  }
  if (response.status === 401 && !isRetry && accessToken !== null) {
    const refreshed = await refreshSession();
    if (refreshed !== null) {
      return apiFetchBlob(path, true);
    }
    sessionExpiredHandler?.();
  }
  if (!response.ok) {
    throw await toApiError(response);
  }
  return response.blob();
}
