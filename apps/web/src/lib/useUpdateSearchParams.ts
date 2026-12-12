import { useCallback } from 'react';
import { useSearchParams } from 'react-router';

/**
 * Filters and paging live in the URL so a filtered list can be bookmarked and shared.
 * Returns the current params and an updater that sets or clears keys; changing a filter
 * returns to page 1 unless `resetPage` is false.
 */
export function useUpdateSearchParams() {
  const [params, setParams] = useSearchParams();
  const update = useCallback(
    (changes: Record<string, string>, resetPage = true) => {
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          for (const [key, value] of Object.entries(changes)) {
            if (value) next.set(key, value);
            else next.delete(key);
          }
          if (resetPage) next.delete('page');
          return next;
        },
        { replace: true },
      );
    },
    [setParams],
  );
  const clear = useCallback(() => setParams(new URLSearchParams(), { replace: true }), [setParams]);
  return { params, update, clear };
}
