import { describe, expect, it } from 'vitest';
import { COURSES } from './courses';
import { codeToWords } from './code';
import type { CodeLanguage } from '../engine/types';

const LANGUAGES: CodeLanguage[] = ['js', 'py', 'rs', 'go'];

describe('COURSES', () => {
  it('has eight courses per language, with unique ids', () => {
    const ids = LANGUAGES.flatMap((lang) => COURSES[lang].map((c) => c.id));
    for (const lang of LANGUAGES) {
      expect(COURSES[lang]).toHaveLength(8);
    }
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('gets harder in order: goals never fall from one course to the next', () => {
    for (const lang of LANGUAGES) {
      const wpm = COURSES[lang].map((c) => c.goalWpm);
      for (let i = 1; i < wpm.length; i++) {
        expect(wpm[i]).toBeGreaterThanOrEqual(wpm[i - 1]!);
      }
    }
  });

  for (const lang of LANGUAGES) {
    for (const course of COURSES[lang]) {
      describe(course.id, () => {
        it('has a title and goals in range', () => {
          expect(course.id.startsWith(`${lang}-`)).toBe(true);
          expect(course.title.trim().length).toBeGreaterThan(0);
          expect(course.goalWpm).toBeGreaterThan(0);
          expect(course.goalWpm).toBeLessThanOrEqual(350);
          expect(course.goalAcc).toBeGreaterThanOrEqual(90);
          expect(course.goalAcc).toBeLessThanOrEqual(100);
        });

        it('is a 4-12 line snippet of at most 70 characters a line, with the code snippet rules', () => {
          const lines = course.snippet.split('\n');
          expect(lines.length).toBeGreaterThanOrEqual(4);
          expect(lines.length).toBeLessThanOrEqual(12);
          for (const line of lines) {
            expect(line.length).toBeLessThanOrEqual(70);
            expect(line.trim().length).toBeGreaterThan(0);
            expect(line).toBe(line.trimEnd());
            expect(line).not.toMatch(/\t/);
            expect(line).toMatch(/^[\x20-\x7e]*$/);
          }
        });

        it('splits into words the typing engine can use', () => {
          const { words, breaks, indent } = codeToWords(course.snippet);
          expect(words.length).toBeGreaterThan(0);
          expect(breaks).toHaveLength(words.length);
          expect(indent).toHaveLength(words.length);
        });
      });
    }
  }
});
