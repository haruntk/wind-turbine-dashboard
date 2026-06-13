import { type ZodType } from 'zod';
import { API_BASE_URL, REQUEST_TIMEOUT_MS } from '@/shared/config';
import { ApiError, NetworkError, type ProblemDetails } from '@/shared/api/problem';
import { clearSession, getToken } from '@/shared/auth/session';

interface RequestOptions<T> {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  body?: unknown;
  /** Runtime contract for the response payload. Omit for 204 endpoints. */
  schema?: ZodType<T>;
  /** Skip the Authorization header (auth endpoints are public). */
  anonymous?: boolean;
  signal?: AbortSignal;
}

export async function request<T = void>(path: string, opts: RequestOptions<T> = {}): Promise<T> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    // Correlates this request with the backend's structured logs.
    'X-Correlation-Id': crypto.randomUUID(),
  };
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  if (!opts.anonymous) {
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  const signal = opts.signal ? AbortSignal.any([opts.signal, timeout]) : timeout;

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method: opts.method ?? 'GET',
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      signal,
    });
  } catch (cause) {
    if (opts.signal?.aborted) throw cause;
    throw new NetworkError(cause);
  }

  if (!response.ok) {
    let problem: ProblemDetails | null = null;
    try {
      problem = (await response.json()) as ProblemDetails;
    } catch {
      /* non-JSON error body */
    }
    const error = new ApiError(response.status, problem);
    // Expired/invalid token: purge the session so route guards redirect to login.
    if (error.isAuthError && !opts.anonymous) clearSession();
    throw error;
  }

  if (response.status === 204) return undefined as T;

  const payload: unknown = await response.json();
  if (!opts.schema) return payload as T;

  const parsed = opts.schema.safeParse(payload);
  if (!parsed.success) {
    // Contract drift: fail loudly in dev, log + trust the payload in prod so a
    // benign additive change doesn't take the console down.
    if (import.meta.env.DEV) {
      throw new Error(`Response contract violation at ${path}: ${parsed.error.message}`);
    }
    console.warn(`API contract drift at ${path}`, parsed.error);
    return payload as T;
  }
  return parsed.data;
}

export const api = {
  get: <T>(path: string, schema: ZodType<T>, signal?: AbortSignal) =>
    request<T>(path, { schema, signal }),
  post: <T>(path: string, body: unknown, schema: ZodType<T>, anonymous = false) =>
    request<T>(path, { method: 'POST', body, schema, anonymous }),
  put: <T>(path: string, body: unknown, schema: ZodType<T>) =>
    request<T>(path, { method: 'PUT', body, schema }),
  delete: (path: string) => request(path, { method: 'DELETE' }),
};
