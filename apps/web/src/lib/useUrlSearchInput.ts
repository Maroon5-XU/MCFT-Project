import { useEffect, useState } from 'react';
import { useDebouncedValue } from './useDebouncedValue';

/**
 * A search box whose committed value lives in the URL. Typing commits once the user pauses,
 * and a change that arrives from outside (the top bar search, back/forward) refills the box.
 */
export function useUrlSearchInput(urlValue: string, commit: (value: string) => void) {
  const [text, setText] = useState(urlValue);
  const [seenUrlValue, setSeenUrlValue] = useState(urlValue);
  const debounced = useDebouncedValue(text.trim());

  // Adjust state while rendering rather than in an effect, so the box never shows stale text.
  if (urlValue !== seenUrlValue) {
    setSeenUrlValue(urlValue);
    // Our own commit echoes back unchanged; anything else came from outside.
    if (urlValue !== debounced) setText(urlValue);
  }

  useEffect(() => {
    if (debounced !== urlValue) commit(debounced);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only react to the typed text
  }, [debounced]);

  return [text, setText] as const;
}
