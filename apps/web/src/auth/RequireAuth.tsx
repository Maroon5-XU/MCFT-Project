import { LogOut, RefreshCw, UserX, WifiOff } from 'lucide-react';
import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { buttonClass } from '../components/ui/buttonStyles';
import { EmptyState } from '../components/ui/EmptyState';
import { FullPageStatus } from '../components/ui/FullPageStatus';
import { useAuth } from './authContext';

/** Renders children only for a signed-in user with an active account. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { state, signOut, retry } = useAuth();
  const location = useLocation();

  switch (state.status) {
    case 'loading':
      return <FullPageStatus label="Loading your account" />;
    case 'signedOut': {
      const next = `${location.pathname}${location.search}`;
      const search = next === '/' ? '' : `?${new URLSearchParams({ next }).toString()}`;
      return <Navigate to={`/login${search}`} replace />;
    }
    case 'noAccess':
      return (
        <FullPageStatus>
          <EmptyState
            size="page"
            icon={UserX}
            title="Your account is not set up yet"
            description="You signed in, but this system has no active account for you. Ask an HR officer or the system administrator to give you access."
            action={
              <button type="button" className={buttonClass} onClick={() => void signOut()}>
                <LogOut aria-hidden="true" focusable="false" />
                Sign out
              </button>
            }
          />
        </FullPageStatus>
      );
    case 'error':
      return (
        <FullPageStatus>
          <EmptyState
            size="page"
            icon={WifiOff}
            title="We could not load your account"
            description={state.message}
            action={
              <button type="button" className={buttonClass} onClick={retry}>
                <RefreshCw aria-hidden="true" focusable="false" />
                Try again
              </button>
            }
          />
        </FullPageStatus>
      );
    case 'signedIn':
      return children;
  }
}
