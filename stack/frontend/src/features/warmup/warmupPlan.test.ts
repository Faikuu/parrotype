import { describe, expect, it } from 'vitest';
import type { BigramStats } from '@/lib/engine/bigrams';
import type { KeyStatsMap } from '@/lib/engine/types';
import { buildWarmupPlan, WARMUP_WORDS } from './warmupPlan';

/** A small seeded generator, so a plan is the same on every run. */
function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Key stats where the given letters were missed often. */
function weakKeys(letters: string[]): KeyStatsMap {
  const out: KeyStatsMap = {};
  for (const ch of 'abcdefghijklmnopqrstuvwxyz') {
    out[ch] = { hits: 50, misses: letters.includes(ch) ? 20 : 0 } as KeyStatsMap[string];
  }
  return out;
}

/** Bigram stats where the given pairs were slow. */
function slowPairs(pairs: string[]): BigramStats {
  const out: BigramStats = {};
  for (const pair of pairs) out[pair] = { total: 4000, count: 4 } as BigramStats[string];
  return out;
}

describe('buildWarmupPlan', () => {
  it('returns the warm-up word count (a words-test size the server accepts)', () => {
    expect(WARMUP_WORDS).toBe(50);
    expect(buildWarmupPlan(weakKeys(['q', 'z']), slowPairs(['th']), 'en', seeded(1))).toHaveLength(WARMUP_WORDS);
  });

  it('still returns a full plan with no key or pair data', () => {
    expect(buildWarmupPlan({}, {}, 'en', seeded(2))).toHaveLength(WARMUP_WORDS);
  });

  it('never repeats a word right after itself', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const plan = buildWarmupPlan(weakKeys(['e', 'a', 'r']), slowPairs(['th', 'he', 'er']), 'en', seeded(seed));
      for (let i = 1; i < plan.length; i++) {
        expect(plan[i]).not.toBe(plan[i - 1]);
      }
    }
  });

  it('is the same for the same seed', () => {
    const a = buildWarmupPlan(weakKeys(['q']), slowPairs(['th']), 'en', seeded(9));
    const b = buildWarmupPlan(weakKeys(['q']), slowPairs(['th']), 'en', seeded(9));
    expect(a).toEqual(b);
  });
});
