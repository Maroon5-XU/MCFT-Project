/** Route `handle` used by the app shell to render the page header and document title. */
export interface PageHandle {
  title: string;
  subtitle: string;
}

export function isPageHandle(value: unknown): value is PageHandle {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as Record<string, unknown>).title === 'string' &&
    typeof (value as Record<string, unknown>).subtitle === 'string'
  );
}
