const DAY_MS = 86_400_000;

/** A UTC day (YYYY-MM-DD) shifted by a number of days. */
export function shiftDay(day: string, by: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + by * DAY_MS).toISOString().slice(0, 10);
}

export interface Streak {
  current: number;
  longest: number;
  /** A warm-up was recorded today (UTC). */
  today: boolean;
}

/**
 * The warm-up streak from the days a warm-up was recorded (2.6). `current` counts consecutive days ending today,
 * or ending yesterday (a streak is still alive until the day ends). `longest` is the longest run ever. Days are
 * UTC; `days` may be unsorted and may repeat.
 */
export function streakFrom(days: readonly string[], today: string): Streak {
  const unique = [...new Set(days)].sort();
  const have = new Set(unique);

  let longest = 0;
  let run = 0;
  let previous: string | null = null;
  for (const day of unique) {
    run = previous !== null && shiftDay(previous, 1) === day ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = day;
  }

  const todayHas = have.has(today);
  const yesterday = shiftDay(today, -1);
  let cursor: string | null = todayHas ? today : have.has(yesterday) ? yesterday : null;
  let current = 0;
  while (cursor !== null && have.has(cursor)) {
    current += 1;
    cursor = shiftDay(cursor, -1);
  }
  return { current, longest, today: todayHas };
}
