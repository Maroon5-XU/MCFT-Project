import type { Session } from '@supabase/supabase-js';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Me } from '@mcft/shared';
import { ApiError, createApiClient } from '../lib/apiClient';
import { getSupabaseAuth, type AuthClient } from './authClient';
import {
  ApiClientContext,
  AuthContext,
  type AuthContextValue,
  type AuthState,
} from './authContext';

interface AuthProviderProps {
  children: ReactNode;
  /** Defaults to Supabase Auth. Tests inject a fake. */
  client?: AuthClient;
}

const ME_QUERY_KEY = 'me';

export function AuthProvider({ children, client: injected }: AuthProviderProps) {
  const client = useMemo(() => injected ?? getSupabaseAuth(), [injected]);
  const queryClient = useQueryClient();
  // undefined while the stored session is being read; null when signed out.
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const api = useMemo(
    () =>
      createApiClient({
        onUnauthenticated: () => {
          // The API rejected the token: drop it locally and return to the sign-in page.
          void client.signOut({ scope: 'local' });
          queryClient.clear();
        },
      }),
    [client, queryClient],
  );

  useEffect(() => {
    let active = true;
    const apply = (next: Session | null) => {
      // The API client reads the token at request time, so refreshed tokens apply at once.
      api.setAccessToken(next?.access_token ?? null);
      setSession(next);
    };
    void client.getSession().then(({ data }) => {
      if (active) apply(data.session);
    });
    const { data } = client.onAuthStateChange((_event, next) => {
      apply(next);
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, [client, api]);

  const userId = session?.user.id;
  const meQuery = useQuery({
    queryKey: [ME_QUERY_KEY, userId],
    queryFn: async ({ signal }) => (await api.request<{ data: Me }>('/me', { signal })).body.data,
    enabled: Boolean(userId),
    staleTime: 5 * 60_000,
    retry: (failureCount, error) =>
      !(error instanceof ApiError && (error.status === 401 || error.status === 403)) &&
      failureCount < 1,
  });

  const signIn = useCallback(
    async (email: string, password: string) => {
      const { error } = await client.signInWithPassword({ email, password });
      if (error) throw error;
    },
    [client],
  );

  const signOut = useCallback(async () => {
    await client.signOut();
    queryClient.clear();
  }, [client, queryClient]);

  const { refetch } = meQuery;
  const retry = useCallback(() => {
    void refetch();
  }, [refetch]);

  const state = useMemo((): AuthState => {
    if (session === undefined) return { status: 'loading' };
    if (session === null) return { status: 'signedOut' };
    if (meQuery.data) return { status: 'signedIn', session, me: meQuery.data };
    if (meQuery.error) {
      if (meQuery.error instanceof ApiError && meQuery.error.status === 403) {
        return { status: 'noAccess', session };
      }
      return { status: 'error', session, message: meQuery.error.message };
    }
    return { status: 'loading' };
  }, [session, meQuery.data, meQuery.error]);

  const value = useMemo(
    (): AuthContextValue => ({ state, signIn, signOut, retry }),
    [state, signIn, signOut, retry],
  );

  return (
    <ApiClientContext value={api}>
      <AuthContext value={value}>{children}</AuthContext>
    </ApiClientContext>
  );
}
