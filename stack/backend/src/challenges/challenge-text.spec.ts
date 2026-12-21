import { BadRequestException } from '@nestjs/common';
import { dailyWords, utcDateString } from '@parrotype/engine';
import type { PrismaService } from '../prisma/prisma.service';
import { buildChallengeText } from './challenge-text';

function prismaWith(quotes: Array<{ text: string; source: string; length: number }> = []) {
  return {
    quote: { findMany: jest.fn(async () => quotes) },
  } as unknown as PrismaService;
}

describe('buildChallengeText', () => {
  const now = new Date('2027-01-15T12:00:00Z');

  it('refuses any mode outside the built-in sources', async () => {
    for (const mode of ['custom', 'zen', 'pangram', 'weak']) {
      await expect(buildChallengeText({ mode: mode as never, mode2: '60', language: 'en' }, prismaWith(), now))
        .rejects.toBeInstanceOf(BadRequestException);
    }
  });

  it('builds a daily challenge from the same text everyone gets that UTC day', async () => {
    const built = await buildChallengeText({ mode: 'daily', language: 'en' }, prismaWith(), now);
    expect(built.mode2).toBe(utcDateString(now.getTime()));
    expect(built.words).toEqual(dailyWords(utcDateString(now.getTime()), 'en'));
  });

  it('builds a words challenge with exactly the chosen number of words', async () => {
    const built = await buildChallengeText({ mode: 'words', mode2: '25', language: 'en' }, prismaWith(), now);
    expect(built.words).toHaveLength(25);
  });

  it('refuses a sub-option that the mode does not have', async () => {
    await expect(buildChallengeText({ mode: 'time', mode2: '45', language: 'en' }, prismaWith(), now))
      .rejects.toBeInstanceOf(BadRequestException);
  });

  it('takes a quote from the database in the chosen length bucket', async () => {
    const short = { text: 'A short line.', source: 'Someone', length: 13 };
    const built = await buildChallengeText({ mode: 'quote', mode2: 'short', language: 'en' }, prismaWith([short]), now);
    expect(built.words).toEqual(['A', 'short', 'line.']);
    expect(built.source).toBe('Someone');
  });

  it('builds a code challenge with its line breaks and indentation', async () => {
    const built = await buildChallengeText({ mode: 'code', language: 'en', codeLanguage: 'py' }, prismaWith(), now);
    expect(built.mode2).toBe('py');
    expect(built.breaks).toHaveLength(built.words.length);
    expect(built.indent).toHaveLength(built.words.length);
  });
});
