import type { Session } from '@supabase/supabase-js';
import { createContext, useContext } from 'react';
import type { AppRole, Me } from '@mcft/shared';
import type { ApiClient } from '../lib/apiClient';

export type AuthState =
  | { status: 'loading' }
  | { status: 'signedOut' }
  | { status: 'signedIn'; session: Session; me: Me }
  /** Signed in to Supabase, but this system has no active account for them. */
  | { status: 'noAccess'; session: Session }
  /** Signed in, but loading the profile failed (network or server). */
  | { status: 'error'; session: Session; message: string };

export interface AuthContextValue {
  state: AuthState;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  retry: () => void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);
/** Separate from AuthContext so API consumers do not re-render on every auth change. */
export const ApiClientContext = createContext<ApiClient | null>(null);

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside <AuthProvider>');
  return value;
}

export function useApi(): ApiClient {
  const value = useContext(ApiClientContext);
  if (!value) throw new Error('useApi must be used inside <AuthProvider>');
  return value;
}

/** The signed-in user. Only call inside routes guarded by <RequireAuth>. */
export function useMe(): Me {
  const { state } = useAuth();
  if (state.status !== 'signedIn') throw new Error('useMe used outside a signed-in route');
  return state.me;
}

export function hasRole(me: Pick<Me, 'role'>, roles: readonly AppRole[]): boolean {
  return roles.includes(me.role);
}
