import { describe, expect, it } from 'vitest';
import { legendRunFromReplay, useLegendRun } from './legendSession';
import type { ReplayDto } from '@/lib/api/types';

function dto(over: { mode?: string; mode2?: string; code?: boolean } = {}): ReplayDto {
  return {
    result: {
      id: 7, name: 'kea', mode: over.mode ?? 'words', mode2: over.mode2 ?? '25', language: 'en',
      wpm: 80, rawWpm: 82, accuracy: 98, consistency: 90, durationMs: 30_000, createdAt: '2026-12-01T00:00:00.000Z',
    },
    replay: {
      v: 1,
      words: ['alpha', 'beta'],
      events: [{ t: 0, k: 'c', ch: 'a' }, { t: 120, k: 's' }],
      ...(over.code ? { code: { breaks: [false, true], indent: [0, 2] } } : {}),
    },
  } as unknown as ReplayDto;
}

describe('legendRunFromReplay', () => {
  it('takes a words replay with its words, events and mode', () => {
    const run = legendRunFromReplay(dto());
    expect(run).toMatchObject({ mode: 'words', mode2: '25', words: ['alpha', 'beta'], resultId: 7 });
    expect(run?.events).toHaveLength(2);
  });

  it('keeps the layout of a code replay', () => {
    const run = legendRunFromReplay(dto({ mode: 'code', mode2: 'py', code: true }));
    expect(run).toMatchObject({ mode: 'code', codeLanguage: 'py', breaks: [false, true], indent: [0, 2] });
  });

  it('does not race a mode that cannot be replayed as a plain test', () => {
    expect(legendRunFromReplay(dto({ mode: 'pangram', mode2: '3' }))).toBeNull();
    expect(legendRunFromReplay(dto({ mode: 'daily', mode2: '2026-12-01' }))).toBeNull();
    expect(legendRunFromReplay(dto({ mode: 'event', mode2: 'autumn' }))).toBeNull();
  });
});

describe('useLegendRun', () => {
  it('hands the run to the test page once', () => {
    const run = legendRunFromReplay(dto())!;
    useLegendRun.getState().start(run);
    expect(useLegendRun.getState().take()?.resultId).toBe(7);
    expect(useLegendRun.getState().take()).toBeNull();
  });
});
