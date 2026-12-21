import type { KeyStatsMap } from '@/lib/engine';

/** A letter needs this many presses before its accuracy means anything. */
export const MIN_LETTER_SAMPLES = 8;

export interface LetterInsight {
  letter: string;
  samples: number;
  /** Share of presses that were correct, 0-100. */
  accuracy: number;
  misses: number;
}

/**
 * Letters from the device's own key statistics, weakest first. Computed here, never sent anywhere. Letters with
 * fewer than MIN_LETTER_SAMPLES presses are left out.
 */
export function letterInsights(stats: KeyStatsMap | undefined): LetterInsight[] {
  return Object.entries(stats ?? {})
    .map(([letter, s]) => ({ letter, samples: s.hits + s.misses, misses: s.misses }))
    .filter((r) => r.samples >= MIN_LETTER_SAMPLES)
    .map((r) => ({ ...r, accuracy: ((r.samples - r.misses) / r.samples) * 100 }))
    .sort((a, b) => a.accuracy - b.accuracy || (a.letter < b.letter ? -1 : a.letter > b.letter ? 1 : 0));
}
