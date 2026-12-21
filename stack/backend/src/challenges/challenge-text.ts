import { BadRequestException } from '@nestjs/common';
import {
  codeForConfig,
  dailyWords,
  quoteToWords,
  utcDateString,
  wordsForConfig,
  type CodeLanguage,
  type TestConfig,
} from '@parrotype/engine';
import type { Language } from '../common/domain';
import type { PrismaService } from '../prisma/prisma.service';

/** The modes a challenge can use: built-in sources only. Pasted or custom text is never sent to the server. */
export type ChallengeMode = 'time' | 'words' | 'quote' | 'daily' | 'code';

export interface ChallengeConfig {
  mode: ChallengeMode;
  mode2?: string;
  language: Language;
  codeLanguage?: CodeLanguage;
}

/** The text of a challenge: the words, the line structure for code, and where a quote came from. */
export interface ChallengeText {
  words: string[];
  breaks?: boolean[];
  indent?: number[];
  source?: string;
  /** The mode2 the challenge is stored with (the time, count, length, date or snippet language). */
  mode2: string;
}

const TIME_OPTIONS = ['15', '30', '60', '120'];
const WORD_OPTIONS = ['10', '25', '50', '100'];
const QUOTE_OPTIONS = ['short', 'medium', 'long', 'any'];

/**
 * Builds the text of a challenge on the server (2.6). The creator never sends text: the words come from a
 * built-in source, so what a friend types is exactly what the link promises. Quotes come from the database,
 * and daily text is the same for everyone on that UTC day.
 */
export async function buildChallengeText(
  config: ChallengeConfig,
  prisma: PrismaService,
  now: Date = new Date(),
): Promise<ChallengeText> {
  switch (config.mode) {
    case 'time':
      return fromWords(config, requireOption(config.mode2, TIME_OPTIONS, 'time'), 'time');
    case 'words':
      return fromWords(config, requireOption(config.mode2, WORD_OPTIONS, 'words'), 'words');
    case 'quote':
      return quoteChallenge(config, requireOption(config.mode2, QUOTE_OPTIONS, 'quote'), prisma);
    case 'daily': {
      const date = utcDateString(now.getTime());
      return { words: dailyWords(date, config.language), mode2: date };
    }
    case 'code': {
      if (!config.codeLanguage) throw new BadRequestException('A code challenge needs a codeLanguage');
      const picked = codeForConfig({ codeLanguage: config.codeLanguage });
      return { words: picked.words, breaks: picked.breaks, indent: picked.indent, mode2: config.codeLanguage };
    }
    default:
      throw new BadRequestException('That mode cannot be challenged');
  }
}

function requireOption(value: string | undefined, allowed: string[], mode: string): string {
  if (value === undefined || !allowed.includes(value)) {
    throw new BadRequestException(`mode2 must be one of ${allowed.join(', ')} for ${mode}`);
  }
  return value;
}

function fromWords(config: ChallengeConfig, option: string, mode: 'time' | 'words'): ChallengeText {
  const testConfig: TestConfig = {
    mode,
    time: mode === 'time' ? (Number(option) as TestConfig['time']) : 60,
    words: mode === 'words' ? (Number(option) as TestConfig['words']) : 25,
    quoteLength: 'any',
    pangramCount: 1,
    punctuation: false,
    numbers: false,
    language: config.language,
    customText: '',
    codeLanguage: config.codeLanguage ?? 'js',
    stopOnError: 'off',
    noBackspace: false,
    suddenDeath: false,
  };
  return { words: wordsForConfig(testConfig), mode2: option };
}

async function quoteChallenge(config: ChallengeConfig, option: string, prisma: PrismaService): Promise<ChallengeText> {
  const bucket = option === 'short' ? { lt: 100 } : option === 'medium' ? { gte: 100, lte: 250 } : option === 'long' ? { gt: 250 } : undefined;
  const quotes = await prisma.quote.findMany({
    where: { language: config.language, ...(bucket ? { length: bucket } : {}) },
    select: { text: true, source: true },
  });
  if (quotes.length === 0) throw new BadRequestException(`No ${option} quotes in ${config.language} yet`);
  const quote = quotes[Math.floor(Math.random() * quotes.length)]!;
  return { words: quoteToWords(quote.text), source: quote.source, mode2: option };
}
