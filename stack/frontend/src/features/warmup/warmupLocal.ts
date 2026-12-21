import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const KEEP = 400;

/**
 * Guests' warm-up days (UTC), kept on this device only. Nothing is sent to the server, and the streak is labelled
 * as not saved wherever it is shown.
 */
interface WarmupLocalState {
  days: string[];
  record: (day: string) => void;
}

export const useWarmupLocal = create<WarmupLocalState>()(
  persist(
    (set) => ({
      days: [],
      record: (day) => set((s) => (s.days.includes(day) ? s : { days: [...s.days, day].slice(-KEEP) })),
    }),
    {
      name: 'parrotype:warmup-local',
      storage: createJSONStorage(() => localStorage),
      // Keep only well-formed days, whatever is stored.
      merge: (persisted, current) => {
        const raw = (persisted as { days?: unknown } | undefined)?.days;
        const days = Array.isArray(raw) ? raw.filter((d): d is string => typeof d === 'string' && DAY.test(d)) : [];
        return { ...current, days };
      },
    },
  ),
);

function shift(day: string, by: number): string {
  const t = Date.parse(`${day}T00:00:00Z`) + by * 86_400_000;
  return new Date(t).toISOString().slice(0, 10);
}

/** Consecutive days ending today or yesterday (UTC), from a list of days. */
export function localStreak(days: readonly string[], today: string): { current: number; today: boolean } {
  const set = new Set(days);
  const doneToday = set.has(today);
  let day = doneToday ? today : shift(today, -1);
  let current = 0;
  while (set.has(day)) {
    current++;
    day = shift(day, -1);
  }
  return { current, today: doneToday };
}
