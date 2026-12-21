import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import type { ProfileSeason } from '@/lib/api/types';
import { TierBadge } from './tiers';

/** A user's standing in past seasons, on their public profile (2.6). Newest season first. */
export function SeasonRecords({ seasons }: { seasons: ProfileSeason[] }) {
  const { t } = useTranslation();
  if (seasons.length === 0) return <p className="text-sub">{t('seasons:recordsEmpty')}</p>;
  return (
    <ul className="flex flex-col gap-2">
      {seasons.map((s) => (
        <li key={s.slug} className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-2">
          <Link to={`/seasons/${encodeURIComponent(s.slug)}`} className="text-text underline-offset-4 hover:underline">
            {s.name}
          </Link>
          <span className="flex items-center gap-4 text-[0.95rem]">
            <TierBadge tier={s.tier} label={t(`seasons:tier.${s.tier}`)} />
            <span className="tabular-nums text-sub">{t('seasons:rank', { rank: s.rank })}</span>
            <span className="tabular-nums text-sub">{s.wpm.toFixed(1)} wpm</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
