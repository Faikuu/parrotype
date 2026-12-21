import { useEffect, useState, type ReactNode } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';
import { CircleCheck } from 'lucide-react';
import { Button } from '@/components/Button';
import { cn } from '@/components/cn';
import { formatDate } from '@/features/account/format';
import { BOARD_LANGUAGES, LANGUAGE_NAMES, type BoardLanguage } from '@/features/account/labels';
import { useAuth } from '@/features/auth/useAuth';
import { leaderboardApi } from '@/lib/api';
import { RaceLegendButton } from '@/features/legend/RaceLegendButton';
import type { LeaderboardEntry } from '@/lib/api/types';
import {
  DAY_OPTIONS,
  TIME_OPTIONS,
  WORDS_OPTIONS,
  apiMode2,
  defaultOption,
  parseFilters,
  utcDate,
  type BoardFilters,
  type BoardMode,
} from './filters';

const NOW_CHECK_MS = 60_000;

/**
 * The current time, for working out which UTC day "today" is. It is checked every minute and when the
 * window regains focus, and only changes (so the page re-renders) when the UTC day changes.
 */
function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const check = () => setNow((prev) => (utcDate(Date.now()) === utcDate(prev) ? prev : Date.now()));
    const id = setInterval(check, NOW_CHECK_MS);
    window.addEventListener('focus', check);
    return () => {
      clearInterval(id);
      window.removeEventListener('focus', check);
    };
  }, []);
  return now;
}

export default function LeaderboardPage() {
  const { t, i18n } = useTranslation();
  const lang = i18n.resolvedLanguage ?? 'en';
  const [params, setParams] = useSearchParams();
  const parsed = parseFilters(params);
  const { user } = useAuth();
  // Following needs a session: a link to it while signed out shows everyone.
  const filters: BoardFilters = { ...parsed, scope: user && parsed.scope === 'following' ? 'following' : 'all' };
  // Daily pills are dates relative to the current UTC day, so they follow midnight UTC.
  const now = useNow();
  const board = apiMode2(filters, now);

  const query = useQuery({
    queryKey: ['leaderboard', filters.scope, filters.mode, board, filters.language, filters.includeUnverified],
    queryFn: ({ signal }) =>
      leaderboardApi.get(
        {
          mode: filters.mode,
          mode2: board,
          language: filters.language,
          scope: filters.scope === 'following' ? 'following' : undefined,
          includeUnverified: filters.includeUnverified,
        },
        signal,
      ),
    placeholderData: keepPreviousData,
  });

  function update(next: BoardFilters) {
    setParams(
      {
        mode: next.mode,
        mode2: next.mode2,
        language: next.language,
        ...(next.scope === 'following' ? { scope: 'following' } : {}),
        ...(next.includeUnverified ? { verified: 'false' } : {}),
      },
      { replace: true },
    );
  }

  const modeOptions: { value: BoardMode; label: string }[] = [
    { value: 'time', label: t('settings:modes.time') },
    { value: 'words', label: t('settings:modes.words') },
    { value: 'daily', label: t('account:modes.daily') },
  ];

  let optionGroup: { label: string; pills: { value: string; label: string }[] };
  if (filters.mode === 'daily') {
    optionGroup = {
      label: t('leaderboard:filters.day'),
      pills: DAY_OPTIONS.map((d) => ({ value: d, label: t(`leaderboard:daily.${d}`) })),
    };
  } else if (filters.mode === 'words') {
    optionGroup = {
      label: t('leaderboard:filters.option'),
      pills: WORDS_OPTIONS.map((n) => ({ value: String(n), label: t('settings:wordCount', { count: n }) })),
    };
  } else {
    optionGroup = {
      label: t('leaderboard:filters.option'),
      pills: TIME_OPTIONS.map((n) => ({ value: String(n), label: t('settings:seconds', { count: n }) })),
    };
  }

  return (
    <div className="pb-16">
      <h1 className="pt-10 text-[1.6rem] font-semibold text-text">{t('leaderboard:title')}</h1>

      <div className="mt-6 flex flex-wrap gap-3">
        {user && (
          <PillGroup label={t('leaderboard:scope.label')}>
            <Pill
              active={filters.scope === 'all'}
              onClick={() => update({ ...filters, scope: 'all' })}
            >
              {t('leaderboard:scope.everyone')}
            </Pill>
            <Pill
              active={filters.scope === 'following'}
              onClick={() => update({ ...filters, scope: 'following' })}
            >
              {t('leaderboard:scope.following')}
            </Pill>
          </PillGroup>
        )}
        <PillGroup label={t('leaderboard:filters.mode')}>
          {modeOptions.map((o) => (
            <Pill
              key={o.value}
              active={filters.mode === o.value}
              onClick={() => update({ ...filters, mode: o.value, mode2: defaultOption(o.value) })}
            >
              {o.label}
            </Pill>
          ))}
        </PillGroup>
        <PillGroup label={optionGroup.label}>
          {optionGroup.pills.map((o) => (
            <Pill
              key={o.value}
              active={filters.mode2 === o.value}
              onClick={() => update({ ...filters, mode2: o.value })}
            >
              {o.label}
            </Pill>
          ))}
        </PillGroup>
        <PillGroup label={t('leaderboard:filters.language')}>
          {BOARD_LANGUAGES.map((code: BoardLanguage) => (
            <Pill
              key={code}
              active={filters.language === code}
              onClick={() => update({ ...filters, language: code })}
            >
              {LANGUAGE_NAMES[code]}
            </Pill>
          ))}
        </PillGroup>
        <PillGroup label={t('leaderboard:includeUnverified')}>
          <Pill
            active={filters.includeUnverified}
            title={t('leaderboard:includeUnverifiedTitle')}
            onClick={() => update({ ...filters, includeUnverified: !filters.includeUnverified })}
          >
            {t('leaderboard:includeUnverified')}
          </Pill>
        </PillGroup>
      </div>

      <div className="mt-8">
        {query.isPending ? (
          <p className="text-sub">{t('common:loading')}</p>
        ) : query.isError ? (
          <div role="alert" className="flex flex-wrap items-center gap-4">
            <p className="text-error">{t('leaderboard:loadError')}</p>
            <Button variant="ghost" onClick={() => void query.refetch()}>
              {t('common:retry')}
            </Button>
          </div>
        ) : query.data.length === 0 ? (
          <p className="text-text">
            {filters.scope === 'following' ? t('leaderboard:followingEmpty') : t('leaderboard:empty')}
          </p>
        ) : (
          <Table entries={query.data} lang={lang} viewer={user?.name ?? null} />
        )}
      </div>
    </div>
  );
}

function PillGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div
      role="group"
      aria-label={label}
      className="flex flex-wrap gap-1 rounded-[10px] bg-surface/60 p-1"
    >
      {children}
    </div>
  );
}

function Pill({
  active,
  onClick,
  children,
  title,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
  title?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      title={title}
      onClick={onClick}
      className={cn(
        'rounded-[6px] px-3 py-1 text-[0.95rem] transition-colors',
        active ? 'text-main' : 'text-sub hover:text-text',
      )}
    >
      {children}
    </button>
  );
}

const CARET_RANKS = 3;

function Table({
  entries,
  lang,
  viewer,
}: {
  entries: LeaderboardEntry[];
  lang: string;
  viewer: string | null;
}) {
  const { t } = useTranslation();
  const fmt = (n: number, digits = 0) =>
    new Intl.NumberFormat(lang, { maximumFractionDigits: digits }).format(n);
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[520px] border-collapse text-left">
        <thead>
          <tr className="text-[0.9rem] text-sub">
            <th scope="col" className="py-2 pr-4 font-normal">{t('leaderboard:cols.rank')}</th>
            <th scope="col" className="py-2 pr-4 font-normal">{t('leaderboard:cols.name')}</th>
            <th scope="col" className="py-2 pr-4 text-right font-normal">{t('account:colWpm')}</th>
            <th scope="col" className="py-2 pr-4 text-right font-normal">{t('account:recent.raw')}</th>
            <th scope="col" className="py-2 pr-4 text-right font-normal">{t('account:colAcc')}</th>
            <th scope="col" className="py-2 pr-4 font-normal">{t('leaderboard:cols.date')}</th>
            <th scope="col" className="py-2 font-normal">
              <span className="sr-only">{t('verify:replayTitle')}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {entries.map((e) => {
            const mine = viewer !== null && e.name === viewer;
            const cell = cn('py-2 pr-4', mine ? 'text-main' : 'text-text');
            return (
              <tr key={`${e.rank}-${e.name}`} className="border-t border-surface">
                <td
                  className={cn(
                    'tabular py-2 pr-4',
                    e.rank <= CARET_RANKS ? 'text-caret' : mine ? 'text-main' : 'text-text',
                  )}
                >
                  {e.rank}
                </td>
                <td className={cell}>
                  <span className="inline-flex items-center gap-1.5">
                    <Link
                      to={`/u/${encodeURIComponent(e.name)}`}
                      className={cn(
                        'underline-offset-4 hover:underline',
                        mine ? 'text-main' : 'text-text',
                      )}
                    >
                      {e.name}
                    </Link>
                    {e.verified && (
                      <CircleCheck
                        size={15}
                        aria-label={t('verify:checkTitle')}
                        role="img"
                        className="shrink-0 text-main"
                      >
                        <title>{t('verify:checkTitle')}</title>
                      </CircleCheck>
                    )}
                  </span>
                </td>
                <td className={cn('tabular text-right', cell)}>{fmt(e.wpm)}</td>
                <td className={cn('tabular text-right', mine ? 'text-main' : 'text-sub', 'py-2 pr-4')}>
                  {fmt(e.rawWpm)}
                </td>
                <td className={cn('tabular text-right', cell)}>{fmt(e.accuracy, 1)}%</td>
                <td className={cn('py-2 pr-4', mine ? 'text-main' : 'text-sub')}>
                  {formatDate(e.createdAt, lang)}
                </td>
                <td className="py-2 text-right">
                  {e.verified && e.resultId !== undefined && (
                    <Link
                      to={`/replay/${e.resultId}`}
                      title={t('verify:watchTitle')}
                      className="text-[0.95rem] text-sub underline-offset-4 hover:text-text hover:underline"
                    >
                      {t('verify:watch')}
                    </Link>
                  )}
                  {e.verified && e.resultId !== undefined && (
                    <span className="ml-3"><RaceLegendButton resultId={e.resultId} /></span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
