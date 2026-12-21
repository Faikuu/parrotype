import { create } from 'zustand';
import type { CodeLanguage, Language, QuoteLength, TestConfig, TimeOption, WordsOption } from '@/lib/engine';

/** A challenge the user chose to take: its text is replayed as the test (2.6). Held in memory until the test page takes it. */
export interface ChallengeRun {
  slug: string;
  mode: 'time' | 'words' | 'quote' | 'daily' | 'code';
  mode2: string;
  language: Language;
  codeLanguage?: CodeLanguage;
  words: string[];
  breaks?: boolean[];
  indent?: number[];
}

interface ChallengeRunState {
  run: ChallengeRun | null;
  start: (run: ChallengeRun) => void;
  take: () => ChallengeRun | null;
}

export const useChallengeRun = create<ChallengeRunState>()((set, get) => ({
  run: null,
  start: (run) => set({ run }),
  take: () => {
    const run = get().run;
    if (run) set({ run: null });
    return run;
  },
}));

/** The test configuration that matches a challenge: the same mode and sub-option, so the stored result matches it. */
export function configForChallenge(base: TestConfig, run: ChallengeRun): TestConfig {
  switch (run.mode) {
    case 'time':
      return { ...base, mode: 'time', time: Number(run.mode2) as TimeOption, language: run.language };
    case 'words':
      return { ...base, mode: 'words', words: Number(run.mode2) as WordsOption, language: run.language };
    case 'quote':
      return { ...base, mode: 'quote', quoteLength: run.mode2 as QuoteLength, language: run.language };
    case 'daily':
      return { ...base, mode: 'daily', language: run.language };
    case 'code':
      return { ...base, mode: 'code', codeLanguage: run.codeLanguage ?? 'js' };
  }
}
