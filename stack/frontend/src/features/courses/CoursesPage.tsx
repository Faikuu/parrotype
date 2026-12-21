import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { cn } from '@/components/cn';
import type { CodeLanguage } from '@/lib/engine';
import { useSettings } from '@/store/settings';
import { courseRows, loadCourseProgress } from './courseProgress';
import { useCourseRun } from './courseRun';

const LANGUAGES: CodeLanguage[] = ['js', 'py', 'rs', 'go'];

/** Code courses (2.6): graded snippets per language. Each opens when the one before it is passed. */
export default function CoursesPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [language, setLanguage] = useState<CodeLanguage>(() => useSettings.getState().codeLanguage);
  // Read when the page opens, so a course passed on the test page shows as passed here.
  const [progress] = useState(() => loadCourseProgress());
  const rows = courseRows(language, progress);

  function start(row: (typeof rows)[number]) {
    const { course } = row;
    useCourseRun.getState().start({
      id: course.id,
      title: course.title,
      language,
      snippet: course.snippet,
      goalWpm: course.goalWpm,
      goalAcc: course.goalAcc,
    });
    navigate('/');
  }

  return (
    <div className="flex flex-col gap-10 pb-16 pt-10">
      <header className="flex flex-col gap-2">
        <h1 className="text-[1.6rem] font-semibold text-text">{t('courses:title')}</h1>
        <p className="max-w-[60ch] text-sub">{t('courses:intro')}</p>
      </header>

      <div role="group" aria-label={t('courses:languageLabel')} className="flex flex-wrap gap-2">
        {LANGUAGES.map((lang) => (
          <button
            key={lang}
            type="button"
            aria-pressed={lang === language}
            onClick={() => setLanguage(lang)}
            className={cn(
              'rounded-md border border-line px-3 py-1.5 text-[0.95rem]',
              lang === language ? 'bg-surface text-text' : 'text-sub hover:text-text',
            )}
          >
            {t(`courses:languages.${lang}`)}
          </button>
        ))}
      </div>

      <ul aria-label={t('courses:listLabel')} className="flex flex-col gap-3">
        {rows.map((row) => (
          <li key={row.course.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
            <div className="flex flex-col gap-1">
              <span className="text-text">
                {t('courses:lesson', { n: row.number })}: {row.course.title}
              </span>
              <span className="text-[0.9rem] text-sub">
                {t('courses:goal', { wpm: row.course.goalWpm, acc: row.course.goalAcc })}
              </span>
              {row.status === 'passed' ? (
                <span className="text-[0.9rem] text-text">{t('courses:passed')}</span>
              ) : row.status === 'locked' ? (
                <span className="text-[0.9rem] text-sub">{t('courses:locked')}</span>
              ) : null}
            </div>
            <button
              type="button"
              disabled={row.status === 'locked'}
              onClick={() => start(row)}
              className="rounded-md border border-line px-4 py-2 text-text hover:bg-surface disabled:cursor-not-allowed disabled:opacity-50"
            >
              {t('courses:start')}
            </button>
          </li>
        ))}
      </ul>
      <p className="text-[0.9rem] text-sub">{t('courses:notSaved')}</p>
    </div>
  );
}
