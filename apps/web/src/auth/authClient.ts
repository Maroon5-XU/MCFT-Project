import { GoTrueClient } from '@supabase/auth-js';
import { readEnv } from '../lib/env';

/** The slice of Supabase Auth the app uses. Tests pass a fake with the same shape. */
export type AuthClient = Pick<
  GoTrueClient,
  'getSession' | 'onAuthStateChange' | 'signInWithPassword' | 'signOut'
>;

let client: GoTrueClient | undefined;

/**
 * Created on first use so tests never need real credentials. The browser talks to Supabase
 * only for sign-in (all data goes through the API), so it loads the auth client alone rather
 * than all of supabase-js, configured the way supabase-js configures it: same endpoint,
 * headers and storage key, so existing sessions carry over.
 */
export function getSupabaseAuth(): AuthClient {
  if (!client) {
    const env = readEnv();
    const base = new URL(
      env.VITE_SUPABASE_URL.endsWith('/') ? env.VITE_SUPABASE_URL : `${env.VITE_SUPABASE_URL}/`,
    );
    const key = env.VITE_SUPABASE_PUBLISHABLE_KEY;
    client = new GoTrueClient({
      url: new URL('auth/v1', base).href,
      headers: { Authorization: `Bearer ${key}`, apikey: key },
      storageKey: `sb-${base.hostname.split('.')[0] ?? 'local'}-auth-token`,
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
    });
  }
  return client;
}
