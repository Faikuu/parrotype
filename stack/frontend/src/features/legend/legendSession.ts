import { create } from 'zustand';
import type { ReplayDto } from '@/lib/api/types';
import type { CodeLanguage, EngineEvent } from '@/lib/engine';

/** Modes a legend can be raced in: they replay as a plain test with the same words (2.6). */
const RACEABLE = new Set(['time', 'words', 'quote', 'code']);

/** A verified replay the user races. `slug` is set so the test page can build the config the same way as a challenge. */
export interface LegendRun {
  slug: string;
  resultId: number;
  name: string;
  mode: 'time' | 'words' | 'quote' | 'code';
  mode2: string;
  language: 'en' | 'pl' | 'de' | 'es';
  codeLanguage?: CodeLanguage;
  words: string[];
  events: EngineEvent[];
  breaks?: boolean[];
  indent?: number[];
}

/** Turns a verified replay into a race, or null for a mode that cannot be raced as a plain test. */
export function legendRunFromReplay(dto: ReplayDto): LegendRun | null {
  const { result, replay } = dto;
  if (!RACEABLE.has(result.mode)) return null;
  const mode = result.mode as LegendRun['mode'];
  return {
    slug: `legend-${result.id}`,
    resultId: result.id,
    name: result.name,
    mode,
    mode2: result.mode2,
    language: result.language as LegendRun['language'],
    ...(mode === 'code' ? { codeLanguage: result.mode2 as CodeLanguage } : {}),
    words: replay.words,
    events: replay.events,
    ...(replay.code ? { breaks: replay.code.breaks, indent: replay.code.indent } : {}),
  };
}

interface LegendRunState {
  run: LegendRun | null;
  start: (run: LegendRun) => void;
  take: () => LegendRun | null;
}

/** Held in memory until the test page takes it. The race is a normal test: its result is saved as an ordinary one. */
export const useLegendRun = create<LegendRunState>()((set, get) => ({
  run: null,
  start: (run) => set({ run }),
  take: () => {
    const run = get().run;
    if (run) set({ run: null });
    return run;
  },
}));
