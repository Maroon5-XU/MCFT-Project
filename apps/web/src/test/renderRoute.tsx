import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import type { AppRole, Me } from '@mcft/shared';
import { expect } from 'vitest';
import { AuthProvider } from '../auth/AuthProvider';
import { routes } from '../routes';
import { createFakeAuthClient, fakeMe, fakeSession } from './fakeAuth';
import { mockApi } from './fakeApi';

interface RenderRouteOptions {
  /** Signed in with this role, or signed out when null. Defaults to admin. */
  role?: AppRole | null;
  me?: Me;
  /** Handles API calls other than GET /me. */
  api?: Parameters<typeof mockApi>[0];
}

/**
 * Renders the real route tree at `path` with a fake session, as a user of `role` would see it.
 * Returns immediately, while the session and profile are still loading.
 */
export function renderRouteNow(path: string, options: RenderRouteOptions = {}) {
  const role = options.role === undefined ? 'admin' : options.role;
  // Passing `me: undefined` explicitly leaves GET /me to the `api` handler.
  const me = 'me' in options ? options.me : role ? fakeMe(role) : undefined;
  const authClient = createFakeAuthClient(role ? fakeSession() : null);
  const fetchMock = mockApi((request) => {
    if (request.method === 'GET' && request.path === '/me' && me) {
      return { status: 200, body: { data: me } };
    }
    return options.api?.(request);
  });
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const utils = render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider client={authClient}>
        <RouterProvider router={router} />
      </AuthProvider>
    </QueryClientProvider>,
  );
  return { router, authClient, fetchMock, queryClient, ...utils };
}

/**
 * Like renderRouteNow, but waits until a page (the app shell or sign-in) has rendered and its
 * code has loaded: pages are split out and load on first visit.
 */
export async function renderRoute(path: string, options: RenderRouteOptions = {}) {
  const result = renderRouteNow(path, options);
  await screen.findByRole('main');
  await waitFor(() =>
    expect(screen.queryByRole('status', { name: 'Loading page' })).not.toBeInTheDocument(),
  );
  return result;
}
