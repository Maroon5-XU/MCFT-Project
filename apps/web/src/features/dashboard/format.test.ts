import { describe, expect, it } from 'vitest';
import { formatCount, formatRate } from './format';

describe('dashboard formatting', () => {
  it('keeps missing values missing', () => {
    expect(formatCount(undefined)).toBeUndefined();
    expect(formatRate(undefined)).toBeUndefined();
  });

  it('formats counts with grouping and rates as whole percentages', () => {
    expect(formatCount(1350)).toBe('1,350');
    expect(formatRate(0.956)).toBe('96%');
    expect(formatRate(0)).toBe('0%');
  });
});
