import { Eye, EyeOff, LogIn } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import { Navigate, useSearchParams } from 'react-router';
import logoUrl from '../assets/mcft-logo.webp';
import { useAuth } from '../auth/authContext';
import { safeRedirectPath } from '../auth/safeRedirect';
import { signInErrorMessage } from '../auth/signInErrors';
import { buttonClass } from '../components/ui/buttonStyles';
import { FullPageStatus } from '../components/ui/FullPageStatus';
import { cx } from '../lib/cx';
import styles from './LoginPage.module.css';

const EMAIL_MAX = 254;
const PASSWORD_MAX = 128;

export function LoginPage() {
  const { state, signIn } = useAuth();
  const [searchParams] = useSearchParams();
  const next = safeRedirectPath(searchParams.get('next'));
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const errorId = useId();

  if (state.status === 'loading' && !submitting) {
    return <FullPageStatus label="Checking your session" />;
  }
  if (state.status !== 'signedOut' && state.status !== 'loading') {
    return <Navigate to={next} replace />;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!email.trim() || !password) {
      setError('Enter your email and password.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await signIn(email.trim(), password);
      // The auth state change re-renders this page, which then redirects to `next`.
    } catch (err) {
      setError(signInErrorMessage(err));
      setSubmitting(false);
    }
  }

  return (
    <div className={styles.page}>
      <title>Sign in · MCFT Skills & Competency</title>
      <main className={styles.card}>
        <img className={styles.logo} src={logoUrl} alt="MCFT" width={56} height={56} />
        <h1 className={styles.title}>Sign in</h1>
        <p className={styles.subtitle}>Employee Skills &amp; Competency Management</p>

        <form
          className={styles.form}
          onSubmit={(event) => void handleSubmit(event)}
          noValidate
          aria-describedby={error ? errorId : undefined}
        >
          {error && (
            <p id={errorId} className={styles.error} role="alert">
              {error}
            </p>
          )}

          <div className={styles.field}>
            <label htmlFor="login-email">Email</label>
            <input
              id="login-email"
              type="email"
              autoComplete="username"
              inputMode="email"
              required
              maxLength={EMAIL_MAX}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              aria-invalid={error ? true : undefined}
              disabled={submitting}
            />
          </div>

          <div className={styles.field}>
            <label htmlFor="login-password">Password</label>
            <div className={styles.passwordRow}>
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                required
                maxLength={PASSWORD_MAX}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                aria-invalid={error ? true : undefined}
                disabled={submitting}
              />
              <button
                type="button"
                className={styles.reveal}
                onClick={() => setShowPassword((value) => !value)}
                aria-pressed={showPassword}
                aria-label="Show password"
              >
                {showPassword ? (
                  <EyeOff aria-hidden="true" focusable="false" />
                ) : (
                  <Eye aria-hidden="true" focusable="false" />
                )}
              </button>
            </div>
          </div>

          <button type="submit" className={cx(buttonClass, styles.submit)} disabled={submitting}>
            <LogIn aria-hidden="true" focusable="false" />
            {submitting ? 'Signing in…' : 'Sign in'}
          </button>
        </form>

        <p className={styles.help}>
          Forgot your password or need an account? Ask the system administrator.
        </p>
      </main>
    </div>
  );
}
