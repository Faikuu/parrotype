import { rankBoard, type BoardRow } from './board';

const at = (ms: number) => new Date(1_700_000_000_000 + ms);
const row = (userId: number, wpm: number, ms: number, resultId = userId * 100 + ms): BoardRow => ({
  userId, name: `user${userId}`, wpm, createdAt: at(ms), resultId,
});

describe('rankBoard', () => {
  it('keeps each player best result, not every result', () => {
    const ranked = rankBoard([row(1, 80, 0), row(1, 95, 10), row(2, 90, 5)]);
    expect(ranked.map((r) => [r.userId, r.wpm])).toEqual([[1, 95], [2, 90]]);
  });

  it('ranks by wpm, highest first, with rank 1 Master', () => {
    const ranked = rankBoard([row(1, 80, 0), row(2, 90, 1), row(3, 70, 2)]);
    expect(ranked.map((r) => [r.userId, r.rank, r.tier])).toEqual([
      [2, 1, 'master'],
      // Of three players, rank 2 is 67 percent down the board, which rounds up to Bronze (the tier rule).
      [1, 2, 'bronze'],
      [3, 3, 'bronze'],
    ]);
  });

  it('gives a tie to the earlier best result, and tied wpm share a rank', () => {
    const ranked = rankBoard([row(1, 90, 50), row(2, 90, 10), row(3, 85, 0)]);
    expect(ranked.map((r) => r.userId)).toEqual([2, 1, 3]);
    const shared = rankBoard([row(1, 90, 0), row(2, 90, 0, 999), row(3, 80, 1)]);
    expect(shared.map((r) => r.rank)).toEqual([1, 1, 3]);
  });

  it('returns an empty board for no results', () => {
    expect(rankBoard([])).toEqual([]);
  });
});
