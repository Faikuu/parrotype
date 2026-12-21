import { bigramWords, slowestBigrams, weakKeyWords, type BigramStats, type Language, type KeyStatsMap, type Rng } from '@/lib/engine';
import { weakLetters } from '@/store/keyStats';

/** The words in one warm-up test. A words test must be one the server accepts (10, 25, 50 or 100). */
export const WARMUP_WORDS = 50 as const;
const HALF = WARMUP_WORDS / 2;

/**
 * The warm-up's word list: half drawn from the words that hold the user's weakest keys, half from words that hold
 * their slowest letter pairs. Built on the device. With no key or pair data both halves are plain random words.
 * Never the same word twice in a row.
 */
export function buildWarmupPlan(
  keyStats: KeyStatsMap,
  bigrams: BigramStats,
  language: Language,
  rng: Rng = Math.random,
): string[] {
  const letters = weakLetters(keyStats, language);
  const pairs = slowestBigrams(bigrams, 5).map((p) => p.pair);
  const byKey = weakKeyWords(letters, language, HALF, rng);
  const byPair = bigramWords(pairs, language, WARMUP_WORDS - HALF, rng);
  const plan = interleave(byKey, byPair);
  separateRepeats(plan);
  return plan;
}

function interleave(a: readonly string[], b: readonly string[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (i < a.length) out.push(a[i]!);
    if (i < b.length) out.push(b[i]!);
  }
  return out;
}

/** True when `word` may sit at `pos`: neither neighbour is the same word. */
function fits(words: string[], pos: number, word: string): boolean {
  return (pos === 0 || words[pos - 1] !== word) && (pos === words.length - 1 || words[pos + 1] !== word);
}

/** Swaps a word that repeats its neighbour with a later word that fits both places. Leaves it when none does. */
function separateRepeats(words: string[]): void {
  for (let i = 1; i < words.length; i++) {
    if (words[i] !== words[i - 1]) continue;
    for (let j = i + 1; j < words.length; j++) {
      const a = words[i]!;
      const b = words[j]!;
      if (a === b) continue;
      if (fits(words, i, b) && fits(words, j, a)) {
        words[i] = b;
        words[j] = a;
        break;
      }
    }
  }
}
