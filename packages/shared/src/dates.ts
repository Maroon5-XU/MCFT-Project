/**
 * MCFT works in Philippine time. Certification and training dates are compared with today's date
 * in Manila, never the browser's or the server's own timezone, so a certificate that expires on
 * 17 December is still valid at 11 PM on 17 December in Manila even on a UTC server.
 */
export const BUSINESS_TIME_ZONE = 'Asia/Manila';

const isoDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: BUSINESS_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Today's date in Manila as YYYY-MM-DD. */
export function manilaToday(now: Date = new Date()): string {
  return isoDateFormatter.format(now);
}

/** Whole days from `from` to `to`, both YYYY-MM-DD. Negative when `to` is earlier. */
export function daysBetween(from: string, to: string): number {
  const MS_PER_DAY = 86_400_000;
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / MS_PER_DAY);
}
