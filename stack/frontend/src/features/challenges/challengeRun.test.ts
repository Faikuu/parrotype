import { describe, expect, it } from 'vitest';
import { configForChallenge, useChallengeRun, type ChallengeRun } from './challengeRun';
import { DEFAULT_SETTINGS } from '@/store/settings';
import { selectTestConfig } from '@/store/settings';

const base = selectTestConfig({ ...DEFAULT_SETTINGS });
const run = (over: Partial<ChallengeRun>): ChallengeRun => ({
  slug: 'abc1234567',
  mode: 'words',
  mode2: '25',
  language: 'pl',
  words: ['alpha'],
  ...over,
});

describe('configForChallenge', () => {
  it('maps a words challenge to its word count and language', () => {
    const cfg = configForChallenge(base, run({ mode: 'words', mode2: '25', language: 'pl' }));
    expect(cfg).toMatchObject({ mode: 'words', words: 25, language: 'pl' });
  });

  it('maps a time challenge to its length', () => {
    expect(configForChallenge(base, run({ mode: 'time', mode2: '30' }))).toMatchObject({ mode: 'time', time: 30 });
  });

  it('maps a quote challenge to its length, and a code challenge to its language', () => {
    expect(configForChallenge(base, run({ mode: 'quote', mode2: 'short' }))).toMatchObject({ mode: 'quote', quoteLength: 'short' });
    expect(configForChallenge(base, run({ mode: 'code', mode2: 'py', codeLanguage: 'py' }))).toMatchObject({ mode: 'code', codeLanguage: 'py' });
  });
});

describe('useChallengeRun', () => {
  it('hands the run to the test page once', () => {
    useChallengeRun.getState().start(run({}));
    expect(useChallengeRun.getState().take()?.slug).toBe('abc1234567');
    expect(useChallengeRun.getState().take()).toBeNull();
  });
});
