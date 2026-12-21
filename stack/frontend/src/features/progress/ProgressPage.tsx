import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { ApiError, progressApi } from '@/lib/api';
import { formatNumber } from '@/features/account/format';
import { LANGUAGE_NAMES } from '@/features/account/labels';
import { useAuth } from '@/features/auth/useAuth';
import { useKeyStats } from '@/store/keyStats';
import { useSettings } from '@/store/settings';
import { utcDateString } from '@/lib/text/daily';
import type { Language } from '@/lib/engine';
import { WeeklyMedianChart } from './ProgressCharts';
import { letterInsights } from './letterInsights';

const currentMonth = () => utcDateString().slice(0, 7);

/** The monthly progress report (2.6): the month's numbers, the change from last month, and on-device letter insights. */
export default function ProgressPage() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const lang = i18n.resolvedLanguage ?? 'en';
  const [month, setMonth] = useState(currentMonth);
  const report = useQuery({
    queryKey: ['progress', month],
    queryFn: ({ signal }) => progressApi.month(month, signal),
    enabled: Boolean(user),
    retry: false,
  });
  const language = useSettings((s) => s.language) as Language;
  const keyStats = useKeyStats((s) => s.byLanguage[language]);

  if (!user) {
    return (
      <div className="flex flex-col gap-4 pb-16 pt-10">
        <h1 className="text-[1.6rem] font-semibold text-text">{t('progress:title')}</h1>
        <Link to="/login" className="self-start text-text underline">{t('progress:signIn')}</Link>
      </div>
    );
  }

  const fmt = (n: number, digits = 0) => formatNumber(n, lang, digits);
  const letters = letterInsights(keyStats);
  const p = report.data;
  const error = report.error;

  return (
    <div className="flex flex-col gap-10 pb-16 pt-10">
      <header className="flex flex-col gap-2">
        <h1 className="text-[1.6rem] font-semibold text-text">{t('progress:title')}</h1>
        <p className="max-w-[60ch] text-sub">{t('progress:intro')}</p>
        <label className="flex items-center gap-3 text-text">
          <span>{t('progress:month')}</span>
          <input
            type="month"
            value={month}
            max={currentMonth()}
            onChange={(e) => e.target.value && setMonth(e.target.value)}
            className="rounded-md border border-line bg-bg px-2 py-1 text-text"
          />
        </label>
      </header>

      {report.isPending ? <p className="text-sub">{t('common:loading')}</p> : null}
      {error ? (
        <p role="alert" className="text-error">
          {error instanceof ApiError && error.status === 404 ? t('progress:unavailable') : t('progress:loadError')}
        </p>
      ) : null}

      {p ? (
        <>
          <section aria-label={t('progress:summary')} className="flex flex-wrap gap-8">
            <p className="text-text">{t('progress:tests', { n: p.tests })}</p>
            {p.averageAccuracy !== null ? (
              <p className="text-text">{t('progress:accuracy', { acc: fmt(p.averageAccuracy, 1) })}</p>
            ) : null}
            <p className="text-sub">
              {p.wpmChange === null
                ? t('progress:noChange')
                : t('progress:change', { change: `${p.wpmChange > 0 ? '+' : ''}${fmt(p.wpmChange, 1)}` })}
            </p>
          </section>

          <section aria-label={t('progress:weekly')} className="flex flex-col gap-3">
            <h2 className="text-[1.1rem] font-semibold text-text">{t('progress:weekly')}</h2>
            {p.weeklyMedianWpm.length > 0 ? (
              <WeeklyMedianChart weeks={p.weeklyMedianWpm} title={t('progress:weekly')} />
            ) : (
              <p className="text-sub">{t('progress:noWeeks')}</p>
            )}
          </section>

          <section className="flex flex-col gap-3">
            <h2 className="text-[1.1rem] font-semibold text-text">{t('progress:personalBests')}</h2>
            {p.personalBests.length === 0 ? (
              <p className="text-sub">{t('progress:noBests')}</p>
            ) : (
              <ul className="flex flex-col gap-1">
                {p.personalBests.map((b, i) => (
                  <li key={`${b.createdAt}-${i}`} className="flex justify-between gap-4 text-text">
                    <span>{b.mode} {b.mode2} · {LANGUAGE_NAMES[b.language as keyof typeof LANGUAGE_NAMES] ?? b.language}</span>
                    <span className="tabular-nums">{fmt(b.wpm, 1)} wpm</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="flex flex-wrap gap-10">
            <div className="flex flex-col gap-2">
              <h2 className="text-[1.05rem] font-semibold text-text">{t('progress:modes')}</h2>
              <ul className="text-sub">
                {Object.entries(p.modes).map(([mode, n]) => (
                  <li key={mode}>{mode}: {fmt(n)}</li>
                ))}
              </ul>
            </div>
            <div className="flex flex-col gap-2">
              <h2 className="text-[1.05rem] font-semibold text-text">{t('progress:languages')}</h2>
              <ul className="text-sub">
                {Object.entries(p.languages).map(([code, n]) => (
                  <li key={code}>{LANGUAGE_NAMES[code as keyof typeof LANGUAGE_NAMES] ?? code}: {fmt(n)}</li>
                ))}
              </ul>
            </div>
          </section>
        </>
      ) : null}

      <section className="flex flex-col gap-3">
        <h2 className="text-[1.1rem] font-semibold text-text">{t('progress:letters')}</h2>
        <p className="text-[0.9rem] text-sub">{t('progress:localNote')}</p>
        {letters.length === 0 ? (
          <p className="text-sub">{t('progress:noLetters')}</p>
        ) : (
          <ul aria-label={t('progress:lettersList')} className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {letters.map((r) => (
              <li key={r.letter} className="flex justify-between rounded-md border border-line px-3 py-2 text-text">
                <span className="font-semibold">{r.letter}</span>
                <span className="tabular-nums text-sub">{fmt(r.accuracy, 0)}% · {r.samples}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
