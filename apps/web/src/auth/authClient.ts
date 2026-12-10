import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { readEnv } from '../lib/env';

/** The slice of Supabase Auth the app uses. Tests pass a fake with the same shape. */
export type AuthClient = Pick<
  SupabaseClient['auth'],
  'getSession' | 'onAuthStateChange' | 'signInWithPassword' | 'signOut'
>;

let client: SupabaseClient | undefined;

/** Created on first use so tests and storybook-style renders never need real credentials. */
export function getSupabaseAuth(): AuthClient {
  if (!client) {
    const env = readEnv();
    client = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_PUBLISHABLE_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
    });
  }
  return client.auth;
}
