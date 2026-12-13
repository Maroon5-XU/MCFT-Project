/** Reads a positive page number from the URL, defaulting to 1. */
export function readPage(params: URLSearchParams): number {
  const value = Number(params.get('page') ?? '1');
  return Number.isInteger(value) && value > 0 ? value : 1;
}
