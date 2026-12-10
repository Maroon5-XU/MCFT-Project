import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { AuthError } from '@supabase/supabase-js';
import { vi } from 'vitest';
import type { AppRole, Me } from '@mcft/shared';
import type { AuthClient } from '../auth/authClient';

type Listener = (event: AuthChangeEvent, session: Session | null) => void;

export function fakeSession(userId = 'user-1'): Session {
  return {
    access_token: `token-for-${userId}`,
    refresh_token: 'refresh',
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    token_type: 'bearer',
    user: {
      id: userId,
      aud: 'authenticated',
      app_metadata: {},
      user_metadata: {},
      created_at: new Date().toISOString(),
    },
  };
}

/** An in-memory stand-in for Supabase Auth. Accepts one email/password pair. */
export function createFakeAuthClient(initial: Session | null, password = 'correct-password') {
  let session = initial;
  const listeners = new Set<Listener>();
  const emit = (event: AuthChangeEvent) =>
    listeners.forEach((listener) => listener(event, session));

  const client = {
    getSession: vi.fn(() => Promise.resolve({ data: { session }, error: null })),
    onAuthStateChange: vi.fn((listener: Listener) => {
      listeners.add(listener);
      return {
        data: {
          subscription: {
            id: 'sub',
            callback: listener,
            unsubscribe: () => listeners.delete(listener),
          },
        },
      };
    }),
    signInWithPassword: vi.fn(({ password: given }: { email: string; password: string }) => {
      if (given !== password) {
        return Promise.resolve({
          data: { user: null, session: null },
          error: new AuthError('Invalid login credentials', 400, 'invalid_credentials'),
        });
      }
      session = fakeSession();
      emit('SIGNED_IN');
      return Promise.resolve({ data: { user: session.user, session }, error: null });
    }),
    signOut: vi.fn(() => {
      session = null;
      emit('SIGNED_OUT');
      return Promise.resolve({ error: null });
    }),
  };
  return client as unknown as AuthClient & typeof client;
}

export function fakeMe(role: AppRole, overrides: Partial<Me> = {}): Me {
  return {
    id: 'user-1',
    email: `${role}@example.com`,
    role,
    employee:
      role === 'admin'
        ? null
        : {
            id: 'emp-1',
            employee_no: 'T-1010',
            first_name: 'Emmanuel',
            last_name: 'Tolentino',
            department: { id: 'dep-1', name: 'Technical Services' },
            position: { id: 'pos-1', title: 'Senior Service Technician' },
          },
    managed_department_ids: role === 'manager' ? ['dep-1'] : [],
    ...overrides,
  };
}
