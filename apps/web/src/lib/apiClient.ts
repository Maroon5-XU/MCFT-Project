import { apiErrorBodySchema, type ErrorCode, type ErrorDetail } from '@mcft/shared';

export const API_BASE = '/api/v1';

/** NETWORK_ERROR never comes from the API: it means the request did not get an answer. */
export type ClientErrorCode = ErrorCode | 'NETWORK_ERROR';

export class ApiError extends Error {
  readonly code: ClientErrorCode;
  readonly status: number;
  readonly details: ErrorDetail[];
  readonly requestId: string | null;

  constructor(
    code: ClientErrorCode,
    message: string,
    status: number,
    details: ErrorDetail[] = [],
    requestId: string | null = null,
  ) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
    this.details = details;
    this.requestId = requestId;
  }
}

export interface ApiResponse<T> {
  body: T;
  /** Record version from the ETag header, for If-Match on the next edit. */
  version: number | null;
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  /** Version the user is editing. Sent as If-Match so stale edits are refused. */
  ifMatch?: number;
  signal?: AbortSignal;
}

export interface ApiClient {
  request<T>(path: string, options?: RequestOptions): Promise<ApiResponse<T>>;
  /** Updated by the auth provider whenever Supabase issues or clears a session. */
  setAccessToken(token: string | null): void;
}

export interface ApiClientOptions {
  /** Called when the API says the session is no longer valid. */
  onUnauthenticated: () => void;
  fetchImpl?: typeof fetch;
}

const GENERIC_MESSAGE = 'Something went wrong on our side. Try again in a moment.';

function parseVersion(etag: string | null): number | null {
  const match = etag?.match(/^(?:W\/)?"(\d+)"$/);
  return match?.[1] ? Number(match[1]) : null;
}

async function toApiError(response: Response): Promise<ApiError> {
  const payload: unknown = await response.json().catch(() => null);
  const parsed = apiErrorBodySchema.safeParse(payload);
  if (!parsed.success) {
    return new ApiError('INTERNAL_ERROR', GENERIC_MESSAGE, response.status);
  }
  const { code, message, details, request_id } = parsed.data.error;
  return new ApiError(code, message, response.status, details, request_id);
}

export function createApiClient({
  onUnauthenticated,
  fetchImpl = (...args) => fetch(...args),
}: ApiClientOptions): ApiClient {
  let accessToken: string | null = null;
  return {
    setAccessToken(token) {
      accessToken = token;
    },
    async request<T>(path: string, options: RequestOptions = {}): Promise<ApiResponse<T>> {
      const headers = new Headers({ Accept: 'application/json' });
      if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`);
      if (options.body !== undefined) headers.set('Content-Type', 'application/json');
      if (options.ifMatch !== undefined) headers.set('If-Match', `"${options.ifMatch}"`);

      let response: Response;
      try {
        response = await fetchImpl(`${API_BASE}${path}`, {
          method: options.method ?? 'GET',
          headers,
          body: options.body === undefined ? null : JSON.stringify(options.body),
          signal: options.signal ?? null,
          credentials: 'omit',
        });
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') throw err;
        throw new ApiError(
          'NETWORK_ERROR',
          'Could not reach the server. Check your connection and try again.',
          0,
        );
      }

      if (!response.ok) {
        const error = await toApiError(response);
        if (error.status === 401) onUnauthenticated();
        throw error;
      }

      const version = parseVersion(response.headers.get('ETag'));
      if (response.status === 204) return { body: undefined as T, version };
      return { body: (await response.json()) as T, version };
    },
  };
}
