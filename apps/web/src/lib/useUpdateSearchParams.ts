import { useCallback, useRef } from 'react';
import { useSearchParams } from 'react-router';

interface Pending {
  /** The query string rendered when these navigations started. */
  from: string;
  /** Query strings navigated to and not yet rendered, oldest first. */
  queue: string[];
}

/**
 * Filters and paging live in the URL so a filtered list can be bookmarked and shared.
 * Returns the current params and an updater that sets or clears keys; changing a filter
 * returns to page 1 unless `resetPage` is false.
 *
 * React Router's functional setter starts from the params of the last render, so changes made
 * before the router renders (quick picks, arrowing through a select) would drop each other, and
 * an earlier navigation rendering in between would roll a later one back. Each update builds on
 * the newest navigation this hook made until the router catches up; a URL it did not set (the
 * top bar search, the back button) wins and starts afresh.
 */
export function useUpdateSearchParams() {
  const [params, setParams] = useSearchParams();
  const pending = useRef<Pending>({ from: '', queue: [] });

  const navigate = useCallback(
    (build: (base: URLSearchParams) => URLSearchParams) => {
      const current = params.toString();
      const { from, queue } = pending.current;
      const seenAt = queue.indexOf(current);
      let base = current;
      if (current === from || seenAt !== -1) {
        base = queue.at(-1) ?? current;
        pending.current = { from: current, queue: queue.slice(seenAt + 1) };
      } else {
        pending.current = { from: current, queue: [] };
      }
      const next = build(new URLSearchParams(base));
      pending.current.queue.push(next.toString());
      setParams(next, { replace: true });
    },
    [params, setParams],
  );

  const update = useCallback(
    (changes: Record<string, string>, resetPage = true) =>
      navigate((next) => {
        for (const [key, value] of Object.entries(changes)) {
          if (value) next.set(key, value);
          else next.delete(key);
        }
        if (resetPage) next.delete('page');
        return next;
      }),
    [navigate],
  );
  const clear = useCallback(() => navigate(() => new URLSearchParams()), [navigate]);
  return { params, update, clear };
}
