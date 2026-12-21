import { describe, expect, it } from 'vitest';
import { letterInsights, MIN_LETTER_SAMPLES } from './letterInsights';

describe('letterInsights', () => {
  it('lists only letters with at least eight samples', () => {
    const rows = letterInsights({ e: { hits: 40, misses: 2 }, q: { hits: 3, misses: 2 }, a: { hits: 5, misses: 2 } });
    expect(MIN_LETTER_SAMPLES).toBe(8);
    expect(rows.map((r) => r.letter)).toEqual(['e']);
  });

  it('orders the weakest letters first', () => {
    const rows = letterInsights({ e: { hits: 40, misses: 2 }, t: { hits: 20, misses: 10 }, o: { hits: 30, misses: 0 } });
    expect(rows.map((r) => r.letter)).toEqual(['t', 'e', 'o']);
    expect(rows[0]!.accuracy).toBeCloseTo(66.7, 1);
  });

  it('is empty with no stats', () => {
    expect(letterInsights(undefined)).toEqual([]);
  });
});
