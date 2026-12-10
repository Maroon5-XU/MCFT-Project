const integer = new Intl.NumberFormat('en-PH', { maximumFractionDigits: 0 });
const percent = new Intl.NumberFormat('en-PH', { style: 'percent', maximumFractionDigits: 0 });

export function formatCount(value: number | undefined): string | undefined {
  return value === undefined ? undefined : integer.format(value);
}

/** Formats a rate between 0 and 1 as a whole percentage. */
export function formatRate(value: number | undefined): string | undefined {
  return value === undefined ? undefined : percent.format(value);
}
