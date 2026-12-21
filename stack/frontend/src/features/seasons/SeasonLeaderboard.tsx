import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';
import { ApiError, seasonsApi } from '@/lib/api';
import { TierBadge } from './tiers';

/** One season's board: rank, player, wpm and tier. Tied best wpm share a rank and a tier (2.6). */
export default function SeasonLeaderboard() {
  const { t } = useTranslation();
  const { slug = '' } = useParams();
  const board = useQuery({
    queryKey: ['seasons', slug, 'board'],
    queryFn: ({ signal }) => seasonsApi.leaderboard(slug, signal),
    retry: false,
  });

  if (board.isError) {
    const notFound = board.error instanceof ApiError && board.error.status === 404;
    return <p role="alert" className="pt-10 text-error">{notFound ? t('seasons:notFound') : t('seasons:loadError')}</p>;
  }
  if (!board.data) return <p className="pt-10 text-sub">{t('common:loading')}</p>;

  const { season, entries } = board.data;
  return (
    <div className="flex flex-col gap-8 pb-16 pt-10">
      <header className="flex flex-col gap-2">
        <Link to="/seasons" className="text-[0.95rem] text-sub hover:text-text">{t('seasons:back')}</Link>
        <h1 className="text-[1.6rem] font-semibold text-text">{season.name}</h1>
        <p className="text-sub">{t(`seasons:mode.${season.mode}`)} · {season.mode2} · {season.language}</p>
      </header>
      {entries.length === 0 ? (
        <p className="text-sub">{t('seasons:emptyBoard')}</p>
      ) : (
        <table className="w-full text-left">
          <caption className="sr-only">{season.name}</caption>
          <thead>
            <tr className="text-[0.85rem] text-sub">
              <th scope="col" className="py-2 pr-4 font-normal">{t('seasons:cols.rank')}</th>
              <th scope="col" className="py-2 pr-4 font-normal">{t('seasons:cols.player')}</th>
              <th scope="col" className="py-2 pr-4 text-right font-normal">{t('seasons:cols.wpm')}</th>
              <th scope="col" className="py-2 font-normal">{t('seasons:cols.tier')}</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((e) => (
              <tr key={`${e.rank}-${e.name}`} className="border-t border-line">
                <td className="py-2 pr-4 tabular-nums text-sub">{e.rank}</td>
                <td className="py-2 pr-4 text-text">{e.name}</td>
                <td className="py-2 pr-4 text-right tabular-nums text-text">{e.wpm.toFixed(1)}</td>
                <td className="py-2">
                  <TierBadge tier={e.tier} label={t(`seasons:tier.${e.tier}`)} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
