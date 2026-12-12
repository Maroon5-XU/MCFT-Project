const integer = new Intl.NumberFormat('en-PH', { maximumFractionDigits: 0 });
const percent = new Intl.NumberFormat('en-PH', { style: 'percent', maximumFractionDigits: 0 });

export function formatCount(value: number | null | undefined): string | undefined {
  return value === undefined || value === null ? undefined : integer.format(value);
}

/** Formats a rate between 0 and 1 as a whole percentage. */
export function formatRate(value: number | null | undefined): string | undefined {
  return value === undefined || value === null ? undefined : percent.format(value);
}

/** "1 person", "12 people". */
export function people(count: number): string {
  return `${integer.format(count)} ${count === 1 ? 'person' : 'people'}`;
}
