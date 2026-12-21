import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type RefObject,
} from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useShallow } from 'zustand/react/shallow';
import { useAuth } from '@/features/auth/useAuth';
import { WARMUP_WORDS } from '@/features/warmup/warmupPlan';
import { useWarmupLocal } from '@/features/warmup/warmupLocal';
import { useWarmupRun } from '@/features/warmup/warmupRun';
import type { QueryClient } from '@tanstack/react-query';
import { ApiError, quotesApi, resultsApi } from '@/lib/api';
import type { Quote, Summary } from '@/lib/api/types';
import { createInitialState, engineReducer, needsMoreWords } from '@/lib/engine/engine';
import { computeResult } from '@/lib/engine/stats';
import { computeBigrams } from '@/lib/engine/bigrams';
import type { EngineAction, EngineExtras, EngineState, Mode, QuoteLength, TestConfig, TestResult } from '@/lib/engine/types';
import { codeForConfig } from '@/lib/text/code';
import { codeToWords } from '@/lib/engine';
import { loadCourseProgress, saveCourseProgress, withCourseAttempt } from '@/features/courses/courseProgress';
import { useCourseRun, type CourseRun } from '@/features/courses/courseRun';
import { configForChallenge, useChallengeRun, type ChallengeRun } from '@/features/challenges/challengeRun';
import { useLegendRun, type LegendRun } from '@/features/legend/legendSession';
import { utcDateString } from '@/lib/text/daily';
import { generateWords, quoteToWords, wordsForConfig } from '@/lib/text/generator';
import { useBigramStats } from '@/store/bigramStats';
import { getDailyGhost, saveDailyGhost } from '@/store/dailyGhost';
import { useKeyStats, weakLetters } from '@/store/keyStats';
import {
  bestKey,
  averageOf,
  isPersonalBest as beatsBest,
  serverBestComparable,
  useLocalBests,
} from '@/store/localBests';
import { selectTestConfig, useSettings, type FunboxId, type PaceCaret } from '@/store/settings';
import { useUi } from '@/store/ui';
import { pickBuiltinQuote } from './builtinQuotes';
import type { GhostRun } from './GhostCaret';
import { applyFunboxWords } from './funbox';
import { buildReplay, mode2Of, toResultInput } from './resultPayload';
import { playKeySound } from './sound';
import { useLayoutKeydown } from './useLayoutInput';

export { mode2Of } from './resultPayload';

/** Tab then Enter within this window restarts the test. */
const TAB_WINDOW_MS = 1000;
const TICK_MS = 100;
/** Extra words generated when a time test runs low on text. */
const APPEND_CHUNK = 50;
/** Tests shorter than this are not saved. */
const MIN_SAVE_MS = 2000;
/** Tests below this accuracy are not saved. */
const MIN_SAVE_ACCURACY = 50;

/**
 * Why a finished test is not saved. 'failed' is sudden death ending the test on a wrong letter; 'funbox' is a
 * test played with a funbox (shown locally only).
 */
export type SkipReason = 'short' | 'accuracy' | 'failed' | 'funbox' | 'course';

export type SaveState =
  | { status: 'idle' }
  | { status: 'saving' }
  /** Saved. `verified` is what the server said about the replay. */
  | { status: 'saved'; verified: boolean }
  /** The server refused the result (a 400): the replay did not match the stats, or the text did not check out. */
  | { status: 'rejected'; message: string }
  | { status: 'error'; message: string }
  | { status: 'anonymous' }
  | { status: 'skipped'; reason: SkipReason };

/** The server's message when a replay does not reproduce the submitted stats. */
export const MISMATCH_MESSAGE = "The result doesn't match its keystrokes";

export interface QuoteInfo {
  loading: boolean;
  source: string | null;
  /** True when the built-in sentence is used instead of an API quote. */
  fallback: boolean;
}

/** A finished test. `isPersonalBest` is false for tests that are too short or inaccurate to count. */
export type FinishedResult = TestResult & { isPersonalBest: boolean };

export interface TypingTest {
  state: ReturnType<typeof createInitialState>;
  result: FinishedResult | null;
  /** Target wpm for the pace caret, or null when there is no pace caret. */
  pace: number | null;
  /** UTC date the current words were generated for. */
  runDate: string;
  saveState: SaveState;
  quote: QuoteInfo;
  inputRef: RefObject<HTMLInputElement | null>;
  onKeyDown: (e: ReactKeyboardEvent<HTMLInputElement>) => void;
  typeText: (text: string) => void;
  restart: () => void;
  repeat: () => void;
  /** Restarts with the same words, racing a ghost of this run. */
  raceGhost: () => void;
  /** The ghost to draw during the test: the daily ghost, or a run being raced. Null when ghosts are off. */
  ghost: GhostRun | null;
  /** Title of the code snippet being typed (code mode), or null. */
  snippetTitle: string | null;
  focusInput: () => void;
}

export interface PaceInput {
  caret: PaceCaret;
  customWpm: number;
  mode: Mode;
  localBest?: number;
  serverBest?: number;
  average: number | null;
}

/**
 * The pace caret's speed. Your best (the higher of the local and account best for this config), your
 * average, or a set speed. Null when there is nothing to pace against, or in zen and custom modes.
 */
export function paceTarget(p: PaceInput): number | null {
  if (p.caret === 'off' || p.mode === 'zen' || p.mode === 'custom') return null;
  switch (p.caret) {
    case 'custom':
      return p.customWpm;
    case 'pb': {
      const best = Math.max(p.localBest ?? -Infinity, p.serverBest ?? -Infinity);
      return Number.isFinite(best) ? best : null;
    }
    case 'average':
      return p.average;
    default:
      return null;
  }
}

/**
 * The account's best wpm for the same mode, mode2 and language, from the summary in the query cache.
 * Only returned when the server's best means the same test (see serverBestComparable).
 */
function serverBestWpm(qc: QueryClient, cfg: TestConfig, date: string): number | undefined {
  if (!serverBestComparable(cfg)) return undefined;
  const mode2 = mode2Of(cfg, date);
  const summary = qc.getQueryData<Summary>(['summary']);
  return summary?.bests.find((b) => b.mode === cfg.mode && b.mode2 === mode2 && b.language === cfg.language)?.wpm;
}

function skipReason(r: TestResult, funboxed: boolean): SkipReason | null {
  if (funboxed) return 'funbox';
  if (r.failed) return 'failed';
  if (r.durationMs < MIN_SAVE_MS) return 'short';
  if (r.accuracy < MIN_SAVE_ACCURACY) return 'accuracy';
  return null;
}

/**
 * Fetches a quote. A 404 for a specific length is retried once with length 'any'
 * (the backend has no quotes for that length in some languages). Other failures throw.
 */
async function fetchQuote(
  language: TestConfig['language'],
  length: QuoteLength,
  signal: AbortSignal,
): Promise<Quote> {
  try {
    return await quotesApi.random({ language, length }, signal);
  } catch (err) {
    if (err instanceof ApiError && err.status === 404 && length !== 'any') {
      return quotesApi.random({ language, length: 'any' }, signal);
    }
    throw err;
  }
}

function quickRestartPending(tabAt: number): boolean {
  return tabAt > 0 && Date.now() - tabAt < TAB_WINDOW_MS;
}

function isEditableOther(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  return el.isContentEditable || el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT';
}

export function useTypingTest(): TypingTest {
  const config = useSettings(useShallow(selectTestConfig));
  const configKey = JSON.stringify(config);
  const restartToken = useUi((s) => s.restartToken);
  const { user, isLoading: authLoading } = useAuth();
  const qc = useQueryClient();

  const [state, dispatch] = useReducer(engineReducer, undefined, () =>
    createInitialState(selectTestConfig(useSettings.getState()), []),
  );
  const stateRef = useRef(state);
  useLayoutEffect(() => {
    stateRef.current = state;
  }, [state]);

  // UTC date the current test's words were generated for (daily mode saves under it).
  const [runDate, setRunDate] = useState(() => utcDateString());
  const paceCaret = useSettings((s) => s.paceCaret);
  const paceWpm = useSettings((s) => s.paceWpm);
  const localBestMap = useLocalBests((s) => s.bests);
  const recentWpm = useLocalBests((s) => s.recentWpm);

  const inputRef = useRef<HTMLInputElement>(null);
  const runRef = useRef(0);
  // The funboxes of the current run: their words are transformed when the run's words are made, and a funboxed run is not saved.
  const runFunboxRef = useRef<FunboxId[]>([]);
  // Whether the current run is a warm-up's final test (2.6): its save carries warmup: true.
  const warmupRunRef = useRef(false);
  // Whether the current run is a code course (2.6): a practice run, never saved as a result.
  const courseRunRef = useRef<CourseRun | null>(null);
  // The challenge this run takes (2.6): its save carries the challenge slug and is a normal, ranked result.
  const challengeRunRef = useRef<ChallengeRun | null>(null);
  const initialWordsRef = useRef<string[]>([]);
  const tabAtRef = useRef(0);
  const composingRef = useRef(false);
  const [saveState, setSaveState] = useState<SaveState>({ status: 'idle' });
  const [quote, setQuote] = useState<QuoteInfo>({ loading: false, source: null, fallback: false });
  // Code mode: the line structure of the words (kept for restarts), and the snippet title to show.
  const extrasRef = useRef<EngineExtras>({});
  const [snippetTitle, setSnippetTitle] = useState<string | null>(null);
  const ghostOn = useSettings((s) => s.ghost);
  const [ghostRun, setGhostRun] = useState<GhostRun | null>(null);
  // A legend race shows its ghost whatever the ghost setting says (2.6).
  const [legendRace, setLegendRace] = useState(false);

  const focusInput = useCallback(() => {
    inputRef.current?.focus({ preventScroll: true });
  }, []);

  // Regenerate the test whenever the config or the restart token changes.
  useLayoutEffect(() => {
    // A code course or a warm-up the user started on its page (2.6), taken once: each replaces the next test.
    // A challenge the user takes (2.6) replaces the next test with its own text and configuration.
    const courseRun = useCourseRun.getState().take();
    const challengeRun = courseRun ? null : useChallengeRun.getState().take();
    const legend: LegendRun | null = courseRun || challengeRun ? null : useLegendRun.getState().take();
    const planWords = courseRun || challengeRun || legend ? null : useWarmupRun.getState().take();
    const settingsCfg = selectTestConfig(useSettings.getState());
    const cfg = courseRun
      ? { ...settingsCfg, mode: 'code' as const, codeLanguage: courseRun.language }
      : challengeRun
        ? configForChallenge(settingsCfg, challengeRun)
        : legend
          ? configForChallenge(settingsCfg, legend)
          : planWords
          ? { ...settingsCfg, mode: 'words' as const, words: WARMUP_WORDS }
          : settingsCfg;
    warmupRunRef.current = planWords !== null;
    courseRunRef.current = courseRun;
    challengeRunRef.current = challengeRun;
    const ghostsOn = useSettings.getState().ghost;
    runRef.current += 1;
    setSaveState({ status: 'idle' });
    setSnippetTitle(null);
    setLegendRace(false);
    extrasRef.current = {};
    runFunboxRef.current = useSettings.getState().funbox;

    // A challenge's text is stored with it, so a quote challenge needs no quote fetch.
    if (cfg.mode !== 'quote' || challengeRun || legend) {
      const now = Date.now();
      const date = utcDateString(now);
      let words: string[];
      let extras: EngineExtras = {};
      const replayed = challengeRun ?? legend;
      if (replayed) {
        words = replayed.words;
        extras = replayed.breaks && replayed.indent ? { code: { breaks: replayed.breaks, indent: replayed.indent } } : {};
      } else if (cfg.mode === 'code' && courseRun) {
        const c = codeToWords(courseRun.snippet);
        words = c.words;
        extras = { code: { breaks: c.breaks, indent: c.indent } };
        setSnippetTitle(courseRun.title);
      } else if (cfg.mode === 'code') {
        const sel = codeForConfig(cfg, Math.random);
        words = sel.words;
        extras = { code: { breaks: sel.breaks, indent: sel.indent } };
        setSnippetTitle(sel.snippet.title);
      } else if (planWords) {
        words = planWords;
      } else {
        const weakKeys = cfg.mode === 'weak' ? weakLetters(useKeyStats.getState().byLanguage[cfg.language], cfg.language) : [];
        words = applyFunboxWords(wordsForConfig(cfg, Math.random, { weakKeys, now }), runFunboxRef.current);
      }
      initialWordsRef.current = words;
      extrasRef.current = extras;
      setRunDate(date);
      // The daily text is the same for everyone today: race the first attempt of it, if there is one.
      const first = cfg.mode === 'daily' && ghostsOn ? getDailyGhost(date, cfg.language) : null;
      if (legend) {
        setGhostRun({ config: cfg, words: legend.words, events: legend.events, ...(legend.breaks && legend.indent ? { code: { breaks: legend.breaks, indent: legend.indent } } : {}) });
      } else {
        setGhostRun(first ? { config: cfg, words: first.words, events: first.events } : null);
      }
      setLegendRace(legend !== null);
      dispatch({ type: 'reset', words, config: cfg, extras });
      setQuote({ loading: false, source: null, fallback: false });
      return;
    }
    setRunDate(utcDateString());
    setGhostRun(null);

    const ctrl = new AbortController();
    initialWordsRef.current = [];
    dispatch({ type: 'reset', words: [], config: cfg });
    setQuote({ loading: true, source: null, fallback: false });

    const apply = (words: string[], info: QuoteInfo) => {
      words = applyFunboxWords(words, runFunboxRef.current);
      initialWordsRef.current = words;
      dispatch({ type: 'reset', words, config: cfg });
      setQuote(info);
    };

    fetchQuote(cfg.language, cfg.quoteLength, ctrl.signal)
      .then((q) => {
        if (ctrl.signal.aborted) return;
        apply(quoteToWords(q.text), { loading: false, source: q.source, fallback: false });
      })
      .catch(() => {
        if (ctrl.signal.aborted) return;
        const b = pickBuiltinQuote(cfg.language);
        apply(quoteToWords(b.text), { loading: false, source: b.source, fallback: true });
      });

    return () => ctrl.abort();
  }, [configKey, restartToken]);

  const status = state.status;

  // Clock: ticks every 100ms while running. Equal states bail out, so this only re-renders when samples change.
  useEffect(() => {
    if (status !== 'running') return;
    const id = setInterval(() => dispatch({ type: 'tick', at: Date.now() }), TICK_MS);
    return () => clearInterval(id);
  }, [status]);

  // Time mode: keep enough words ahead of the caret.
  useEffect(() => {
    if (status === 'running' && needsMoreWords(state)) {
      const more = generateWords(selectTestConfig(useSettings.getState()), APPEND_CHUNK);
      dispatch({ type: 'append', words: applyFunboxWords(more, runFunboxRef.current) });
    }
  }, [status, state]);

  useEffect(() => {
    useUi.getState().setTyping(status === 'running');
  }, [status]);

  useEffect(() => () => useUi.getState().setTyping(false), []);

  // The personal best is decided once per finished run, against the bests as they were before this run is
  // written to them (the effect below does that). It is kept with the state it was decided for, so later
  // changes (the signed-in user, the cached summary, the local best just written) cannot flip it.
  const [pbSnapshot, setPbSnapshot] = useState<{ state: EngineState; isPersonalBest: boolean } | null>(null);
  useLayoutEffect(() => {
    if (status !== 'finished' || pbSnapshot?.state === state) return;
    const r = computeResult(state);
    let isPb = false;
    if (!skipReason(r, runFunboxRef.current.length > 0)) {
      const key = bestKey(state.config, mode2Of(state.config, runDate));
      const local = useLocalBests.getState().bests[key]?.wpm;
      const server = user ? serverBestWpm(qc, state.config, runDate) : undefined;
      isPb = beatsBest(r.wpm, local, server);
    }
    setPbSnapshot({ state, isPersonalBest: isPb });
  }, [status, state, runDate, qc, user, pbSnapshot]);

  const result = useMemo<FinishedResult | null>(() => {
    if (status !== 'finished') return null;
    const r = computeResult(state);
    return { ...r, isPersonalBest: pbSnapshot?.state === state && pbSnapshot.isPersonalBest };
  }, [status, state, pbSnapshot]);

  // Once per finished run: fold its key stats into the local totals, and its wpm into the local bests.
  const recordedRun = useRef(-1);
  useEffect(() => {
    if (status !== 'finished' || !result) return;
    const run = runRef.current;
    if (recordedRun.current === run) return;
    recordedRun.current = run;
    useKeyStats.getState().record(result.keyStats, state.config.language);
    const funboxed = runFunboxRef.current.length > 0;
    const course = courseRunRef.current;
    // A course attempt updates the course progress only; it is not a local best (2.6).
    if (course) {
      if (!skipReason(result, funboxed)) {
        saveCourseProgress(withCourseAttempt(loadCourseProgress(), course, { wpm: result.wpm, accuracy: result.accuracy }));
      }
    } else if (!skipReason(result, funboxed)) {
      useLocalBests.getState().record(bestKey(state.config, mode2Of(state.config, runDate)), result);
    }
    // Code snippets are not English text, so their pairs stay out of the letter statistics.
    if (state.config.mode !== 'code') {
      useBigramStats.getState().record(computeBigrams(state), state.config.language);
    }
    // The first attempt at today's daily text is kept as the ghost for the later attempts.
    if (state.config.mode === 'daily' && state.events.length > 0 && !funboxed) {
      saveDailyGhost(runDate, state.config.language, { words: state.words, events: state.events });
    }
  }, [status, result, state, runDate]);

  // Save a finished test once auth has settled. Each run is submitted at most once.
  const submittedRun = useRef(-1);
  useEffect(() => {
    if (status !== 'finished' || !result) return;
    const run = runRef.current;
    if (submittedRun.current === run) return;
    if (authLoading) return;
    submittedRun.current = run;

    const cfg = state.config;
    // A course run is practice: it is never saved as a result, whatever its numbers (2.6).
    const reason = courseRunRef.current ? 'course' : skipReason(result, runFunboxRef.current.length > 0);
    if (reason) {
      setSaveState({ status: 'skipped', reason });
      return;
    }
    if (!user) {
      // A guest's warm-up day is kept on this device only (labelled as not saved on the warm-up page).
      if (warmupRunRef.current) useWarmupLocal.getState().record(utcDateString());
      setSaveState({ status: 'anonymous' });
      return;
    }
    setSaveState({ status: 'saving' });
    // The replay is what the server re-runs to verify the stats. Null past its caps: the result is saved unverified.
    const input = toResultInput(cfg, result, runDate, buildReplay(state), {
      warmup: warmupRunRef.current,
      ...(challengeRunRef.current ? { challengeId: challengeRunRef.current.slug } : {}),
    });
    resultsApi.submit(input).then(
      (saved) => {
        if (runRef.current !== run) return;
        setSaveState({ status: 'saved', verified: saved.verified === true });
        void qc.invalidateQueries({ queryKey: ['results'] });
        void qc.invalidateQueries({ queryKey: ['summary'] });
        void qc.invalidateQueries({ queryKey: ['insights'] });
      },
      (err: unknown) => {
        if (runRef.current !== run) return;
        if (err instanceof ApiError && err.status === 400) {
          setSaveState({ status: 'rejected', message: err.message });
          return;
        }
        const message = err instanceof Error ? err.message : 'unknown error';
        setSaveState({ status: 'error', message });
      },
    );
  }, [status, result, state, runDate, user, authLoading, qc]);

  const pace = paceTarget({
    caret: paceCaret,
    customWpm: paceWpm,
    mode: state.config.mode,
    localBest: localBestMap[bestKey(state.config, mode2Of(state.config, runDate))]?.wpm,
    serverBest: user ? serverBestWpm(qc, state.config, runDate) : undefined,
    average: averageOf(recentWpm),
  });

  const canType = useCallback((): boolean => {
    const ui = useUi.getState();
    if (ui.commandLineOpen || ui.customTextOpen) return false;
    return !document.querySelector('[aria-modal="true"]');
  }, []);

  const playable = useCallback((): boolean => {
    const s = stateRef.current;
    return s.status !== 'finished' && (s.words.length > 0 || s.config.mode === 'zen');
  }, []);

  /**
   * Sends one action to the engine and plays its sound. The reducer runs here as well, from the last
   * committed state, so each key's sound knows whether it was right (React applies the same actions).
   */
  const apply = useCallback((base: ReturnType<typeof createInitialState>, action: EngineAction) => {
    const next = engineReducer(base, action);
    if (next !== base) {
      const { sound, soundVolume } = useSettings.getState();
      if (action.type === 'char' || action.type === 'space') {
        const added = next.keystrokes[next.keystrokes.length - 1];
        const error = action.type === 'char' && added !== undefined && !added.correct;
        playKeySound({ profile: sound, volume: soundVolume, kind: action.type === 'space' ? 'space' : 'key', error });
      } else if (action.type === 'backspace') {
        playKeySound({ profile: sound, volume: soundVolume, kind: 'backspace' });
      }
    }
    return next;
  }, []);

  const typeText = useCallback(
    (text: string) => {
      if (!canType() || !playable()) return;
      let base = stateRef.current;
      for (const ch of text) {
        const at = Date.now();
        let action: EngineAction;
        if (ch === ' ') action = { type: 'space', at };
        else if (ch === '\n' || ch === '\r') action = { type: 'newline', at };
        else if (ch.charCodeAt(0) < 32) continue;
        else action = { type: 'char', char: ch, at };
        base = apply(base, action);
        dispatch(action);
      }
    },
    [canType, playable, apply],
  );

  // Keyboard layout emulation: mapped physical keys type the layout's characters (see useLayoutInput).
  const handleLayoutKey = useLayoutKeydown((ch) => typeText(ch));

  const backspace = useCallback(
    (word: boolean) => {
      if (!canType()) return;
      const action: EngineAction = { type: 'backspace', at: Date.now(), word };
      apply(stateRef.current, action);
      dispatch(action);
    },
    [canType, apply],
  );

  const newline = useCallback(() => {
    if (!canType()) return;
    dispatch({ type: 'newline', at: Date.now() });
  }, [canType]);

  const restart = useCallback(() => {
    useUi.getState().restart();
    focusInput();
  }, [focusInput]);

  const repeat = useCallback(() => {
    const cfg = selectTestConfig(useSettings.getState());
    runRef.current += 1;
    setSaveState({ status: 'idle' });
    dispatch({ type: 'reset', words: initialWordsRef.current, config: cfg, extras: extrasRef.current });
    focusInput();
  }, [focusInput]);

  // Race your ghost: the same words again, with this run's keystrokes replayed as a caret.
  const raceGhost = useCallback(() => {
    const s = stateRef.current;
    if (s.status !== 'finished' || s.events.length === 0) return;
    setGhostRun({ config: s.config, words: s.words, events: s.events, ...(s.code ? { code: s.code } : {}) });
    repeat();
  }, [repeat]);

  // Native input listeners: beforeinput (desktop + most mobile), composition, and an input fallback.
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;

    const onBeforeInput = (e: Event) => {
      const ie = e as InputEvent;
      if (ie.isComposing || composingRef.current) return;
      if (ie.inputType === 'insertCompositionText') return;
      const type = ie.inputType;
      if (type === 'insertText' || (!type && ie.data)) {
        ie.preventDefault();
        if (ie.data) typeText(ie.data);
        return;
      }
      ie.preventDefault();
      if (type === 'deleteContentBackward') backspace(false);
      else if (type === 'deleteWordBackward') backspace(true);
      else if (type === 'insertLineBreak' || type === 'insertParagraph') newline();
      // Paste, drop and everything else is ignored.
    };
    const onCompositionStart = () => {
      composingRef.current = true;
    };
    const onCompositionEnd = (e: Event) => {
      composingRef.current = false;
      const data = (e as CompositionEvent).data;
      el.value = '';
      if (data) typeText(data);
    };
    const onInput = (e: Event) => {
      if ((e as InputEvent).isComposing || composingRef.current) return;
      const v = el.value;
      if (!v) return;
      el.value = '';
      typeText(v);
    };

    el.addEventListener('beforeinput', onBeforeInput);
    el.addEventListener('compositionstart', onCompositionStart);
    el.addEventListener('compositionend', onCompositionEnd);
    el.addEventListener('input', onInput);
    return () => {
      el.removeEventListener('beforeinput', onBeforeInput);
      el.removeEventListener('compositionstart', onCompositionStart);
      el.removeEventListener('compositionend', onCompositionEnd);
      el.removeEventListener('input', onInput);
    };
  }, [typeText, backspace, newline]);

  // Keys that need the input focused: Backspace, Space, Enter.
  const onKeyDown = useCallback(
    (e: ReactKeyboardEvent<HTMLInputElement>) => {
      if (e.nativeEvent.isComposing || e.keyCode === 229) return;
      if (handleLayoutKey(e.nativeEvent)) return;
      const mod = e.ctrlKey || e.altKey || e.metaKey;
      switch (e.key) {
        case 'Backspace':
          e.preventDefault();
          backspace(mod);
          return;
        case ' ':
          e.preventDefault();
          if (!mod) typeText(' ');
          return;
        case 'Enter':
          // Quick restart (tab + enter) is handled on window.
          if (quickRestartPending(tabAtRef.current)) return;
          e.preventDefault();
          // Zen finishes on Shift+Enter only. Elsewhere Enter is the line break of a code test (or a no-op).
          if (e.shiftKey || stateRef.current.config.mode !== 'zen') newline();
          return;
        default:
          return;
      }
    },
    [backspace, typeText, newline, handleLayoutKey],
  );

  // Window keys: quick restart, and redirecting typing to the input when nothing is focused.
  useEffect(() => {
    const onWindowKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || !canType()) return;
      const { quickRestart } = useSettings.getState();

      if (e.key === 'Tab') {
        if (quickRestart === 'tab' && !e.shiftKey) tabAtRef.current = Date.now();
        return;
      }
      if (e.key === 'Enter' && quickRestart === 'tab' && !e.shiftKey && quickRestartPending(tabAtRef.current)) {
        tabAtRef.current = 0;
        e.preventDefault();
        restart();
        return;
      }
      if (e.key === 'Escape' && quickRestart === 'esc' && !(e.ctrlKey || e.metaKey || e.altKey || e.shiftKey)) {
        e.preventDefault();
        restart();
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (isEditableOther(e.target)) return;

      const target = e.target;
      const onBody =
        target === null ||
        target === document.body ||
        target === document.documentElement ||
        (target instanceof HTMLElement && target.dataset.typingRedirect !== undefined);
      if (!onBody) return;

      // A remapped key types its character here and moves focus to the input for what follows.
      if (handleLayoutKey(e)) {
        focusInput();
        return;
      }

      if (e.key === ' ') {
        e.preventDefault();
        focusInput();
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        focusInput();
      } else if (e.key.length === 1) {
        // Focus during keydown so the character lands in the input.
        focusInput();
      }
    };
    window.addEventListener('keydown', onWindowKey);
    return () => window.removeEventListener('keydown', onWindowKey);
  }, [canType, focusInput, restart, handleLayoutKey]);

  return {
    state,
    result,
    pace,
    runDate,
    saveState,
    quote,
    inputRef,
    onKeyDown,
    typeText,
    restart,
    repeat,
    raceGhost,
    ghost: ghostOn || legendRace ? ghostRun : null,
    snippetTitle,
    focusInput,
  };
}
