import { RefreshCw, TriangleAlert } from 'lucide-react';
import { isRouteErrorResponse, useRouteError } from 'react-router';
import { buttonClass } from '../components/ui/buttonStyles';
import { EmptyState } from '../components/ui/EmptyState';
import { NotFoundPage } from './NotFoundPage';

/**
 * Shown when a page throws while rendering or loading. It never prints the error itself,
 * which could expose internal details; the error is logged to the console for developers.
 */
export function RouteErrorPage() {
  const error = useRouteError();

  if (isRouteErrorResponse(error) && error.status === 404) {
    return <NotFoundPage />;
  }

  if (import.meta.env.DEV) {
    // eslint-disable-next-line no-console -- surface the original error while developing
    console.error(error);
  }

  return (
    <EmptyState
      size="page"
      icon={TriangleAlert}
      title="Something went wrong"
      description="This page failed to load. Reload to try again. If it keeps happening, tell the system administrator."
      action={
        <button type="button" className={buttonClass} onClick={() => window.location.reload()}>
          <RefreshCw aria-hidden="true" focusable="false" />
          Reload page
        </button>
      }
    />
  );
}
