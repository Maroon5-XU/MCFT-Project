import { describe, expect, it } from 'vitest';
import { wholePercents } from './wholePercents';

describe('wholePercents', () => {
  it('rounds shares so they add up to 100', () => {
    expect(wholePercents([25, 15])).toEqual([63, 37]);
    expect(wholePercents([21, 2, 0, 2])).toEqual([84, 8, 0, 8]);
    expect(wholePercents([1, 1, 1])).toEqual([34, 33, 33]);
  });

  it('gives zeros when there is nothing to split', () => {
    expect(wholePercents([0, 0])).toEqual([0, 0]);
  });
});
