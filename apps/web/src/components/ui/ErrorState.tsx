import { RefreshCw, TriangleAlert } from 'lucide-react';
import { ApiError } from '../../lib/apiClient';
import { secondaryButtonClass } from './buttonStyles';
import { EmptyState } from './EmptyState';

interface ErrorStateProps {
  title: string;
  error: unknown;
  onRetry: () => void;
  size?: 'panel' | 'page';
}

/** A failed load: what went wrong, a retry, and the reference support needs to find it. */
export function ErrorState({ title, error, onRetry, size = 'page' }: ErrorStateProps) {
  const message = error instanceof Error ? error.message : 'Something went wrong.';
  const requestId = error instanceof ApiError ? error.requestId : null;
  return (
    <EmptyState
      icon={TriangleAlert}
      size={size}
      title={title}
      description={
        <>
          {message}
          {requestId && (
            <>
              <br />
              <small>Reference: {requestId}</small>
            </>
          )}
        </>
      }
      action={
        <button type="button" className={secondaryButtonClass} onClick={onRetry}>
          <RefreshCw aria-hidden="true" focusable="false" />
          Try again
        </button>
      }
    />
  );
}
