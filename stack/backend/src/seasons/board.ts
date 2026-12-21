import { tierFor, type Tier } from './season-tiers';

/** One verified result on a season board: who, what wpm, when, and which result it is. */
export interface BoardRow {
  userId: number;
  name: string;
  wpm: number;
  createdAt: Date;
  resultId: number;
}

export interface RankedRow extends BoardRow {
  rank: number;
  tier: Tier;
}

/**
 * Ranks a season board (2.6). Each player counts once, with their best result: the highest wpm, a tie going
 * to the earlier result, then to the lower result id. Players are ordered by wpm, highest first; players with
 * the same wpm share a rank, and the next rank skips them. The tier comes from the ranked players' count.
 */
export function rankBoard(rows: readonly BoardRow[]): RankedRow[] {
  const best = new Map<number, BoardRow>();
  for (const r of rows) {
    const cur = best.get(r.userId);
    if (!cur || isBetter(r, cur)) best.set(r.userId, r);
  }
  const sorted = [...best.values()].sort(
    (a, b) => b.wpm - a.wpm || a.createdAt.getTime() - b.createdAt.getTime() || a.resultId - b.resultId,
  );
  const total = sorted.length;
  let rank = 0;
  let lastWpm = Number.NaN;
  return sorted.map((row, index) => {
    if (row.wpm !== lastWpm) {
      rank = index + 1;
      lastWpm = row.wpm;
    }
    return { ...row, rank, tier: tierFor(rank, total) };
  });
}

function isBetter(a: BoardRow, b: BoardRow): boolean {
  if (a.wpm !== b.wpm) return a.wpm > b.wpm;
  const time = a.createdAt.getTime() - b.createdAt.getTime();
  if (time !== 0) return time < 0;
  return a.resultId < b.resultId;
}
