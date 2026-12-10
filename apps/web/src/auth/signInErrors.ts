import { isAuthError } from '@supabase/supabase-js';

/** Turns a Supabase sign-in failure into a message a user can act on. */
export function signInErrorMessage(error: unknown): string {
  if (isAuthError(error)) {
    if (error.code === 'invalid_credentials' || error.status === 400) {
      return 'The email or password is incorrect.';
    }
    if (error.status === 429 || error.code === 'over_request_rate_limit') {
      return 'Too many sign-in attempts. Wait a few minutes and try again.';
    }
    if (error.code === 'email_not_confirmed') {
      return 'Your email address has not been confirmed yet. Ask an administrator for help.';
    }
    if (error.status === 0 || error.name === 'AuthRetryableFetchError') {
      return 'Could not reach the sign-in service. Check your connection and try again.';
    }
  }
  return 'Sign-in failed. Try again, and tell an administrator if it keeps happening.';
}
