import { describe, expect, it } from 'vitest';
import { COURSES } from '@/lib/engine';
import { courseRows, parseCourseProgress, withCourseAttempt } from './courseProgress';

const first = COURSES.js[0]!;

describe('course progress', () => {
  it('passes a course only when both goals are met', () => {
    const below = withCourseAttempt({}, first, { wpm: first.goalWpm - 1, accuracy: 100 });
    expect(below[first.id]?.passed).toBe(false);
    const met = withCourseAttempt({}, first, { wpm: first.goalWpm, accuracy: first.goalAcc });
    expect(met[first.id]?.passed).toBe(true);
  });

  it('keeps a pass once earned, and the best values across attempts', () => {
    let p = withCourseAttempt({}, first, { wpm: first.goalWpm, accuracy: first.goalAcc });
    p = withCourseAttempt(p, first, { wpm: 5, accuracy: 60 });
    expect(p[first.id]).toEqual({ passed: true, bestWpm: first.goalWpm, bestAcc: first.goalAcc });
  });

  it('opens each course when the one before it is passed', () => {
    const none = courseRows('js', {}).map((r) => r.status);
    expect(none.slice(0, 2)).toEqual(['available', 'locked']);
    const after = courseRows('js', { [first.id]: { passed: true, bestWpm: 1, bestAcc: 1 } }).map((r) => r.status);
    expect(after.slice(0, 3)).toEqual(['passed', 'available', 'locked']);
  });

  it('drops unknown courses and malformed records', () => {
    const parsed = parseCourseProgress({
      [first.id]: { passed: true, bestWpm: 40, bestAcc: 97 },
      'js-99': { passed: true, bestWpm: 40, bestAcc: 97 },
      'py-01': { passed: 'yes', bestWpm: 40, bestAcc: 97 },
      'rs-01': { passed: true, bestWpm: -1, bestAcc: 97 },
    });
    expect(Object.keys(parsed)).toEqual([first.id]);
  });
});
