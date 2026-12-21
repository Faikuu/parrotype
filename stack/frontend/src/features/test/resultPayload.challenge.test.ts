import { describe, expect, it } from 'vitest';
import { toResultInput } from './resultPayload';
import type { TestConfig, TestResult } from '@/lib/engine/types';

const config = { mode: 'words', time: 60, words: 25, language: 'en', punctuation: false, numbers: false, quoteLength: 'any' } as unknown as TestConfig;
const result = {
  wpm: 60, rawWpm: 62, accuracy: 97, consistency: 90, durationMs: 50_000,
  charStats: { correct: 240, incorrect: 6, extra: 0, missed: 0 },
} as unknown as TestResult;

describe('toResultInput: challenge', () => {
  it('sends the challenge slug with a take', () => {
    const input = toResultInput(config, result, '2026-12-21', null, { challengeId: 'abc1234567' });
    expect(input.challengeId).toBe('abc1234567');
  });

  it('leaves the challenge out of an ordinary test', () => {
    expect(toResultInput(config, result, '2026-12-21', null)).not.toHaveProperty('challengeId');
  });
});
