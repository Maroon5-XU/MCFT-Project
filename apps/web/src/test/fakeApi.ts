import { vi } from 'vitest';

type Handler = (request: {
  method: string;
  path: string;
  body: unknown;
  headers: Headers;
}) => { status: number; body?: unknown; headers?: Record<string, string> } | undefined;

/**
 * Replaces fetch with a tiny router over /api/v1 paths. Unhandled requests fail the test
 * loudly instead of hanging.
 */
export function mockApi(handler: Handler) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const href = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const url = new URL(href, 'http://localhost');
    const method = init?.method ?? 'GET';
    const body: unknown = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
    const path = `${url.pathname.replace(/^\/api\/v1/, '')}${url.search}`;
    const result = handler({ method, path, body, headers: new Headers(init?.headers) });
    if (!result) throw new Error(`Unhandled request in test: ${method} ${path}`);
    await Promise.resolve();
    return new Response(result.body === undefined ? null : JSON.stringify(result.body), {
      status: result.status,
      headers: { 'Content-Type': 'application/json', ...result.headers },
    });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

export function apiError(status: number, code: string, message: string, details?: unknown[]) {
  return {
    status,
    body: { error: { code, message, ...(details ? { details } : {}), request_id: 'req_test' } },
  };
}
