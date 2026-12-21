/** The fields of a result a progress report reads. */
export interface ProgressRow {
  wpm: number;
  accuracy: number;
  consistency: number;
  durationMs: number;
  mode: string;
  mode2: string;
  language: string;
  verified: boolean;
  createdAt: string;
}

export interface WeeklyMedian {
  /** The Monday (UTC) that starts the ISO week, YYYY-MM-DD. */
  week: string;
  medianWpm: number;
}

export interface PersonalBest {
  mode: string;
  mode2: string;
  language: string;
  wpm: number;
  createdAt: string;
}

export interface ProgressReport {
  month: string;
  tests: number;
  totalTimeMs: number;
  weeklyMedianWpm: WeeklyMedian[];
  /** This month's median wpm minus the previous month's, or null when either month has no results. */
  wpmChange: number | null;
  averageAccuracy: number | null;
  averageConsistency: number | null;
  personalBests: PersonalBest[];
  modes: Record<string, number>;
  languages: Record<string, number>;
}

/** The median of numbers, or null for none. */
export function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/** The Monday (UTC, YYYY-MM-DD) that starts the ISO week of a date. */
function weekStart(date: Date): string {
  const day = (date.getUTCDay() + 6) % 7; // Monday = 0
  const monday = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() - day));
  return monday.toISOString().slice(0, 10);
}

/**
 * The monthly progress report (2.6), computed from a month's results and the previous month's. Weeks are ISO
 * weeks in UTC. A personal best is a verified result that beats the best earlier verified result, in the same
 * month, for the same mode, sub-option and language; the first verified result of a board in a month is not one.
 */
export function computeProgress(rows: readonly ProgressRow[], month: string, previous: readonly ProgressRow[]): ProgressReport {
  const sorted = [...rows].sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  const byWeek = new Map<string, number[]>();
  for (const r of sorted) {
    const week = weekStart(new Date(r.createdAt));
    byWeek.set(week, [...(byWeek.get(week) ?? []), r.wpm]);
  }
  const weeklyMedianWpm = [...byWeek.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([week, wpms]) => ({ week, medianWpm: median(wpms)! }));

  const thisMedian = median(sorted.map((r) => r.wpm));
  const previousMedian = median(previous.map((r) => r.wpm));
  const wpmChange = thisMedian === null || previousMedian === null ? null : thisMedian - previousMedian;

  const best = new Map<string, number>();
  const personalBests: PersonalBest[] = [];
  for (const r of sorted) {
    if (!r.verified) continue;
    const key = `${r.mode}|${r.mode2}|${r.language}`;
    const earlier = best.get(key);
    if (earlier !== undefined && r.wpm > earlier) {
      personalBests.push({ mode: r.mode, mode2: r.mode2, language: r.language, wpm: r.wpm, createdAt: r.createdAt });
    }
    best.set(key, Math.max(earlier ?? r.wpm, r.wpm));
  }

  const modes: Record<string, number> = {};
  const languages: Record<string, number> = {};
  for (const r of sorted) {
    modes[r.mode] = (modes[r.mode] ?? 0) + 1;
    languages[r.language] = (languages[r.language] ?? 0) + 1;
  }

  const avg = (values: number[]) => (values.length === 0 ? null : values.reduce((s, v) => s + v, 0) / values.length);
  return {
    month,
    tests: sorted.length,
    totalTimeMs: sorted.reduce((s, r) => s + r.durationMs, 0),
    weeklyMedianWpm,
    wpmChange,
    averageAccuracy: avg(sorted.map((r) => r.accuracy)),
    averageConsistency: avg(sorted.map((r) => r.consistency)),
    personalBests,
    modes,
    languages,
  };
}
