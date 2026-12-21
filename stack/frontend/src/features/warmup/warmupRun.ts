import { create } from 'zustand';

/**
 * The words of a warm-up the user has started and not yet typed. The test page takes them once, when it builds its
 * next test, so a later ordinary test is never a warm-up. Held in memory only.
 */
interface WarmupRunState {
  words: string[] | null;
  start: (words: string[]) => void;
  take: () => string[] | null;
}

export const useWarmupRun = create<WarmupRunState>()((set, get) => ({
  words: null,
  start: (words) => set({ words }),
  take: () => {
    const words = get().words;
    if (words) set({ words: null });
    return words;
  },
}));
