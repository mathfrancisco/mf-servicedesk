export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly requestId?: string;

  constructor(status: number, code: string, message: string, requestId?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.requestId = requestId;
  }
}

type Query = Record<string, string | number | boolean | null | undefined>;

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH';
  body?: unknown;
  query?: Query;
  signal?: AbortSignal;
  /** Não tratar 401 como sessão expirada (usado por /me e logout). */
  skipUnauthorized?: boolean;
}

let unauthorizedHandler: (() => void) | null = null;

export function setUnauthorizedHandler(handler: (() => void) | null) {
  unauthorizedHandler = handler;
}

function buildUrl(path: string, query?: Query) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== null && value !== '') params.set(key, String(value));
  }
  const qs = params.toString();
  return `/api${path}${qs ? `?${qs}` : ''}`;
}

const networkError = () =>
  new ApiError(0, 'NETWORK_ERROR', 'Não foi possível conectar ao servidor.');

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function toApiError(status: number, payload: unknown): ApiError {
  const raw = isRecord(payload) && isRecord(payload.error) ? payload.error : undefined;
  const code = typeof raw?.code === 'string' ? raw.code : `HTTP_${status}`;
  const message = typeof raw?.message === 'string' ? raw.message : '';
  const requestId = typeof raw?.requestId === 'string' ? raw.requestId : undefined;
  return new ApiError(status, code, message, requestId);
}

export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, query, signal, skipUnauthorized } = options;
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  let response: Response;
  let text: string;
  try {
    response = await fetch(buildUrl(path, query), {
      method,
      headers,
      credentials: 'same-origin',
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    });
    text = response.status === 204 ? '' : await response.text();
  } catch (error) {
    if (signal?.aborted) throw error;
    throw networkError();
  }

  let payload: unknown;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = undefined; // corpo não-JSON (ex.: página de erro do proxy)
    }
  }

  if (!response.ok) {
    const error = toApiError(response.status, payload);
    if (response.status === 401 && error.code !== 'INVALID_CREDENTIALS' && !skipUnauthorized) {
      unauthorizedHandler?.();
    }
    throw error;
  }
  if (response.status !== 204 && payload === undefined) {
    throw new ApiError(response.status, 'INVALID_RESPONSE', 'Resposta inesperada do servidor.');
  }
  return payload as T;
}

export async function requestData<T>(path: string, options?: RequestOptions): Promise<T> {
  return (await request<{ data: T }>(path, options)).data;
}
