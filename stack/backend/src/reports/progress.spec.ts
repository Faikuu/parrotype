import { computeProgress, median, type ProgressRow } from './progress';

const row = (over: Partial<ProgressRow> & { createdAt: string }): ProgressRow => ({
  wpm: 80, accuracy: 97, consistency: 90, durationMs: 60_000, mode: 'time', mode2: '60', language: 'en', verified: true,
  ...over,
});

describe('median', () => {
  it('takes the middle value, or the mean of the middle two', () => {
    expect(median([5, 1, 3])).toBe(3);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(median([])).toBeNull();
  });
});

describe('computeProgress', () => {
  it('counts a single result in the month', () => {
    const p = computeProgress([row({ createdAt: '2027-01-05T10:00:00Z' })], '2027-01', []);
    expect(p.tests).toBe(1);
    expect(p.totalTimeMs).toBe(60_000);
    expect(p.averageAccuracy).toBe(97);
  });

  it('gives weekly medians by ISO week (weeks start on Monday, UTC)', () => {
    const rows = [
      row({ createdAt: '2027-01-04T10:00:00Z', wpm: 60 }), // Monday 4 Jan
      row({ createdAt: '2027-01-06T10:00:00Z', wpm: 80 }), // Wednesday, same week
      row({ createdAt: '2027-01-11T10:00:00Z', wpm: 100 }), // Monday 11 Jan
    ];
    const p = computeProgress(rows, '2027-01', []);
    expect(p.weeklyMedianWpm).toEqual([
      { week: '2027-01-04', medianWpm: 70 },
      { week: '2027-01-11', medianWpm: 100 },
    ]);
  });

  it('reports no change when the previous month has no results', () => {
    expect(computeProgress([row({ createdAt: '2027-01-05T10:00:00Z' })], '2027-01', []).wpmChange).toBeNull();
  });

  it('reports the change in median wpm from the previous month', () => {
    const now = [row({ createdAt: '2027-01-05T10:00:00Z', wpm: 90 })];
    const before = [row({ createdAt: '2026-12-05T10:00:00Z', wpm: 70 })];
    expect(computeProgress(now, '2027-01', before).wpmChange).toBe(20);
  });

  it('counts a personal best only for a verified result that beats an earlier one in the same month', () => {
    const rows = [
      row({ createdAt: '2027-01-02T10:00:00Z', wpm: 80, verified: true }),
      row({ createdAt: '2027-01-03T10:00:00Z', wpm: 90, verified: false }), // unverified: never a best
      row({ createdAt: '2027-01-04T10:00:00Z', wpm: 95, verified: true }), // beats 80 (verified)
    ];
    const p = computeProgress(rows, '2027-01', []);
    expect(p.personalBests.map((b) => b.wpm)).toEqual([95]);
  });

  it('counts the mode and language mix', () => {
    const rows = [
      row({ createdAt: '2027-01-02T10:00:00Z', mode: 'time', language: 'en' }),
      row({ createdAt: '2027-01-03T10:00:00Z', mode: 'words', language: 'pl' }),
    ];
    const p = computeProgress(rows, '2027-01', []);
    expect(p.modes).toEqual({ time: 1, words: 1 });
    expect(p.languages).toEqual({ en: 1, pl: 1 });
  });
});
