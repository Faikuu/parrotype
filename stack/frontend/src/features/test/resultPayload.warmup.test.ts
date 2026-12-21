import { describe, expect, it } from 'vitest';
import { toResultInput } from './resultPayload';
import type { TestConfig, TestResult } from '@/lib/engine/types';

const config: TestConfig = {
  mode: 'words',
  time: 60,
  words: 50,
  language: 'en',
  punctuation: false,
  numbers: false,
  quoteLength: 'any',
} as unknown as TestConfig;

const result = {
  wpm: 60, rawWpm: 62, accuracy: 97, consistency: 90, durationMs: 50_000,
  charStats: { correct: 240, incorrect: 6, extra: 0, missed: 0 },
} as unknown as TestResult;

describe('toResultInput: warm-up flag', () => {
  it('leaves warmup out of an ordinary test', () => {
    const input = toResultInput(config, result, '2026-12-21', null);
    expect(input).not.toHaveProperty('warmup');
  });

  it('sends warmup: true for a warm-up test', () => {
    const input = toResultInput(config, result, '2026-12-21', null, { warmup: true });
    expect(input.warmup).toBe(true);
    expect(input.mode).toBe('words');
    expect(input.mode2).toBe('50');
  });
});
