import { COURSES, type CodeLanguage, type Course } from '@/lib/engine';

/** localStorage key for the code course progress (2.6). */
export const COURSES_STORAGE_KEY = 'parrotype:courses';

/** What is kept per course: passed once, and the best values across attempts. Same shape as Learn's record. */
export interface CourseRecord {
  passed: boolean;
  bestWpm: number;
  bestAcc: number;
}
export type CourseProgress = Record<string, CourseRecord>;
export interface CourseResult {
  wpm: number;
  accuracy: number;
}

export type CourseStatus = 'locked' | 'available' | 'passed';

export interface CourseRow {
  course: Course;
  /** 1-based position within its language. */
  number: number;
  status: CourseStatus;
}

const KNOWN_IDS = new Set(Object.values(COURSES).flatMap((list) => list.map((c) => c.id)));

/** A course passes when both goals are met. */
export function passesCourse(course: Pick<Course, 'goalWpm' | 'goalAcc'>, result: CourseResult): boolean {
  return result.wpm >= course.goalWpm && result.accuracy >= course.goalAcc;
}

/** Keeps only well-formed records for known courses. Anything else is dropped rather than trusted. */
export function parseCourseProgress(raw: unknown): CourseProgress {
  const out: CourseProgress = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!KNOWN_IDS.has(id) || !value || typeof value !== 'object') continue;
    const { passed, bestWpm, bestAcc } = value as Record<string, unknown>;
    if (typeof passed !== 'boolean') continue;
    if (typeof bestWpm !== 'number' || !Number.isFinite(bestWpm) || bestWpm < 0 || bestWpm > 350) continue;
    if (typeof bestAcc !== 'number' || !Number.isFinite(bestAcc) || bestAcc < 0 || bestAcc > 100) continue;
    out[id] = { passed, bestWpm, bestAcc };
  }
  return out;
}

function defaultStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** Reads the progress. Unreadable, missing or invalid data gives an empty progress. */
export function loadCourseProgress(storage: Storage | null = defaultStorage()): CourseProgress {
  if (!storage) return {};
  try {
    const raw = storage.getItem(COURSES_STORAGE_KEY);
    return raw === null ? {} : parseCourseProgress(JSON.parse(raw));
  } catch {
    return {};
  }
}

/** Writes the progress. False when it could not be stored; the page still works from memory for this visit. */
export function saveCourseProgress(progress: CourseProgress, storage: Storage | null = defaultStorage()): boolean {
  if (!storage) return false;
  try {
    storage.setItem(COURSES_STORAGE_KEY, JSON.stringify(progress));
    return true;
  } catch {
    return false;
  }
}

/** The progress with one attempt added: the best values kept, and passed once any attempt passes. */
export function withCourseAttempt(progress: CourseProgress, course: Course, result: CourseResult): CourseProgress {
  const prev = progress[course.id];
  const record: CourseRecord = {
    passed: (prev?.passed ?? false) || passesCourse(course, result),
    bestWpm: Math.max(prev?.bestWpm ?? 0, result.wpm),
    bestAcc: Math.max(prev?.bestAcc ?? 0, result.accuracy),
  };
  return { ...progress, [course.id]: record };
}

/** The courses of one language with their status. Course 1 is open; each later one opens when the one before passes. */
export function courseRows(language: CodeLanguage, progress: CourseProgress): CourseRow[] {
  const list = COURSES[language];
  return list.map((course, i) => {
    const passed = progress[course.id]?.passed === true;
    const open = i === 0 || progress[list[i - 1]!.id]?.passed === true;
    const status: CourseStatus = passed ? 'passed' : open ? 'available' : 'locked';
    return { course, number: i + 1, status };
  });
}
