import { API_BASE_URL } from '@/config';
import { serviceNow, syncServiceClock } from '@/lib/clock';
import { createStore } from '@/lib/store';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    /** Seconds to wait before asking again, when the server says so. */
    readonly retryAfter: number | null = null,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/** The list that was being added to has reached the limit of the server. */
export const isFull = (error: unknown) => error instanceof ApiError && error.code === 'conflict';

/** The request never got an answer: no network, server down, or timeout. */
export class NetworkError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NetworkError';
  }
}

/** Worth another try later, as opposed to a refusal. */
export const isTemporary = (error: unknown) => !(error instanceof ApiError) || error.status === 429 || error.status >= 500;

export const connectivity = createStore({ offline: false, lastSuccessAt: 0 });

/** Set by the session module, so that this file does not depend on it. */
interface TokenProvider {
  accessToken: () => Promise<string | null>;
  /** Returns a new access token, or null when the session is over. */
  renew: (rejected: string) => Promise<string | null>;
}
let tokens: TokenProvider | null = null;
export const setTokenProvider = (provider: TokenProvider) => {
  tokens = provider;
};

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  /** JSON body. */
  body?: unknown;
  form?: FormData;
  auth?: boolean;
  signal?: AbortSignal;
  headers?: Record<string, string>;
  timeoutMs?: number;
}

export type Signal = AbortSignal | undefined;
/** An id inside a path. */
export const id = encodeURIComponent;

export const absoluteUrl = (path: string) => (/^https?:/.test(path) ? path : `${API_BASE_URL}${path}`);

/** Status and headers, with a body already downloaded: nothing is left to wait for. */
export interface Answer<T> {
  status: number;
  headers: Headers;
  body: T;
}
type Read<T> = (response: Response) => Promise<T>;

interface Reply<T> {
  response: Response;
  body: T | null;
  failure: string | null;
}

/** The timeout covers the body too: a stalled download must not look like endless loading. */
async function send<T>(path: string, options: RequestOptions, token: string | null, read: Read<T>): Promise<Reply<T>> {
  const { method = 'GET', body, form, signal, headers, timeoutMs = 12_000 } = options;
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal?.aborted) abort();
  signal?.addEventListener('abort', abort);
  const { lastSuccessAt } = connectivity.get();
  let late = false;
  const timer = setTimeout(() => {
    late = true;
    abort();
  }, timeoutMs);
  try {
    const response = await fetch(absoluteUrl(path), {
      method,
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : null),
        ...(token ? { Authorization: `Bearer ${token}` } : null),
        ...headers,
      },
      body: form ?? (body !== undefined ? JSON.stringify(body) : undefined),
    });
    const serviceTime = Number(response.headers.get('X-Service-Time'));
    if (serviceTime) syncServiceClock(serviceTime);
    const usable = response.ok;
    const received = usable && response.status !== 204 ? await read(response) : null;
    const failure = usable || response.status === 304 ? null : await response.text();
    connectivity.set({ offline: false, lastSuccessAt: serviceNow() });
    return { response, body: received, failure };
  } catch (error) {
    if (signal?.aborted) throw error;
    // One slow answer among others is not a lost network.
    if (!late || connectivity.get().lastSuccessAt === lastSuccessAt) connectivity.set({ offline: true });
    throw new NetworkError(error instanceof Error ? error.message : String(error));
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}

function toApiError(response: Response, text: string): ApiError {
  const retryAfter = Number(response.headers.get('Retry-After')) || null;
  try {
    const { error } = JSON.parse(text) as { error: { code: string; message: string } };
    return new ApiError(response.status, error.code, error.message, retryAfter);
  } catch {
    return new ApiError(response.status, response.status >= 500 ? 'internal' : 'bad_request', response.statusText, retryAfter);
  }
}

export async function requestAs<T>(path: string, read: Read<T>, options: RequestOptions = {}): Promise<Answer<T | null>> {
  let token = options.auth && tokens ? await tokens.accessToken() : null;
  if (options.auth && !token) throw new ApiError(401, 'unauthorized', 'not signed in');
  let reply = await send(path, options, token, read);
  if (reply.response.status === 401 && token && tokens) {
    token = await tokens.renew(token);
    if (token) reply = await send(path, options, token, read);
  }
  const { response, body, failure } = reply;
  if (failure !== null) throw toApiError(response, failure);
  return { status: response.status, headers: response.headers, body };
}

export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { body: text } = await requestAs(path, (response) => response.text(), options);
  return (text ? JSON.parse(text) : undefined) as T;
}

export function query(params: Record<string, string | number | null | undefined>): string {
  const pairs = Object.entries(params)
    .filter(([, value]) => value !== null && value !== undefined && value !== '')
    .map(([key, value]) => `${key}=${encodeURIComponent(value!)}`);
  return pairs.length ? `?${pairs.join('&')}` : '';
}
