export type Tier = 'master' | 'diamond' | 'gold' | 'silver' | 'bronze';

/**
 * The tier of a player in a season (2.6). Rank 1 is always Master, so a small season still has one. The rest
 * come from the rank's percentile of the ranked players, rounded up: Diamond top 5%, Gold top 20%, Silver top
 * 50%, Bronze the rest.
 */
export function tierFor(rank: number, total: number): Tier {
  if (rank <= 1) return 'master';
  const percent = Math.ceil((rank / total) * 100);
  if (percent <= 5) return 'diamond';
  if (percent <= 20) return 'gold';
  if (percent <= 50) return 'silver';
  return 'bronze';
}
