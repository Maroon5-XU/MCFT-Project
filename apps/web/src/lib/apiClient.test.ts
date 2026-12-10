import { describe, expect, it, vi } from 'vitest';
import { ApiError, createApiClient } from './apiClient';

function jsonResponse(status: number, body: unknown, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });
}

function setup(response: Response | Error, token: string | null = 'token-123') {
  const fetchImpl = vi.fn<typeof fetch>(() =>
    response instanceof Error ? Promise.reject(response) : Promise.resolve(response),
  );
  const onUnauthenticated = vi.fn();
  const client = createApiClient({ onUnauthenticated, fetchImpl });
  client.setAccessToken(token);
  return { client, fetchImpl, onUnauthenticated };
}

describe('createApiClient', () => {
  it('sends the token, JSON body and If-Match, and reads the version from ETag', async () => {
    const { client, fetchImpl } = setup(jsonResponse(200, { data: { id: 'x' } }, { ETag: '"4"' }));

    const result = await client.request<{ data: { id: string } }>('/departments/x', {
      method: 'PATCH',
      body: { name: 'Ops' },
      ifMatch: 3,
    });

    expect(result).toEqual({ body: { data: { id: 'x' } }, version: 4 });
    const [url, init] = fetchImpl.mock.calls[0] ?? [];
    expect(url).toBe('/api/v1/departments/x');
    const headers = new Headers(init?.headers);
    expect(headers.get('Authorization')).toBe('Bearer token-123');
    expect(headers.get('If-Match')).toBe('"3"');
    expect(init?.body).toBe('{"name":"Ops"}');
  });

  it('turns the standard error envelope into an ApiError', async () => {
    const { client } = setup(
      jsonResponse(422, {
        error: {
          code: 'VALIDATION_FAILED',
          message: 'Required fields are missing or invalid.',
          details: [{ field: 'name', issue: 'Too short.' }],
          request_id: 'req_1',
        },
      }),
    );

    const error = await client.request('/departments').catch((err: unknown) => err);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      code: 'VALIDATION_FAILED',
      status: 422,
      details: [{ field: 'name', issue: 'Too short.' }],
      requestId: 'req_1',
    });
  });

  it('signs the user out when the API answers 401', async () => {
    const { client, onUnauthenticated } = setup(
      jsonResponse(401, {
        error: { code: 'UNAUTHENTICATED', message: 'Sign in.', request_id: 'req_2' },
      }),
    );
    await expect(client.request('/me')).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
    expect(onUnauthenticated).toHaveBeenCalledOnce();
  });

  it('reports network failures without leaking the browser message', async () => {
    const { client } = setup(new TypeError('Failed to fetch'));
    await expect(client.request('/me')).rejects.toMatchObject({ code: 'NETWORK_ERROR', status: 0 });
  });

  it('treats a non-JSON error page as a server error', async () => {
    const { client } = setup(new Response('<html>Bad gateway</html>', { status: 502 }));
    await expect(client.request('/me')).rejects.toMatchObject({
      code: 'INTERNAL_ERROR',
      status: 502,
    });
  });

  it('returns undefined for 204 No Content', async () => {
    const { client } = setup(new Response(null, { status: 204 }));
    await expect(client.request('/skills/x', { method: 'DELETE' })).resolves.toEqual({
      body: undefined,
      version: null,
    });
  });
});
