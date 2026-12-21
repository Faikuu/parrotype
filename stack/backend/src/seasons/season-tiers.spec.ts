import { tierFor } from './season-tiers';

describe('tierFor', () => {
  it('gives rank 1 Master whatever the size of the season', () => {
    expect(tierFor(1, 1)).toBe('master');
    expect(tierFor(1, 3)).toBe('master');
    expect(tierFor(1, 100)).toBe('master');
  });

  it('gives the rest of the tiers by percentile, rounded up', () => {
    expect(tierFor(5, 100)).toBe('diamond');
    expect(tierFor(6, 100)).toBe('gold');
    expect(tierFor(20, 100)).toBe('gold');
    expect(tierFor(21, 100)).toBe('silver');
    expect(tierFor(50, 100)).toBe('silver');
    expect(tierFor(51, 100)).toBe('bronze');
  });

  it('rounds a percentile up: 2 of 3 is 67 percent, so Bronze', () => {
    expect(tierFor(2, 3)).toBe('bronze');
  });
});
