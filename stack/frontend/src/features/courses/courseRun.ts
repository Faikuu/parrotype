import { create } from 'zustand';
import type { CodeLanguage } from '@/lib/engine';

/** A course the user started and has not typed yet. The test page takes it once, when it builds its next test. */
export interface CourseRun {
  id: string;
  title: string;
  language: CodeLanguage;
  snippet: string;
  goalWpm: number;
  goalAcc: number;
}

interface CourseRunState {
  run: CourseRun | null;
  start: (run: CourseRun) => void;
  take: () => CourseRun | null;
}

/** Held in memory only. A course's result is practice: it is never saved as a ranked result (2.6). */
export const useCourseRun = create<CourseRunState>()((set, get) => ({
  run: null,
  start: (run) => set({ run }),
  take: () => {
    const run = get().run;
    if (run) set({ run: null });
    return run;
  },
}));
