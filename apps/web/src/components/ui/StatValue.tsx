interface StatValueProps {
  /** Formatted value, or undefined while there is no data. */
  value: string | undefined;
}

/** Renders a statistic, or an em dash that screen readers announce as "No data yet". */
export function StatValue({ value }: StatValueProps) {
  if (value !== undefined) return <>{value}</>;
  return (
    <>
      <span aria-hidden="true">—</span>
      <span className="visually-hidden">No data yet</span>
    </>
  );
}
