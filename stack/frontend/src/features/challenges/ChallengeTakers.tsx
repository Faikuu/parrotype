import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { challengesApi } from '@/lib/api';

/** The verified takers of a challenge, best first. */
export function ChallengeTakers({ slug }: { slug: string }) {
  const { t } = useTranslation();
  const takers = useQuery({
    queryKey: ['challenge', slug, 'takers'],
    queryFn: ({ signal }) => challengesApi.takers(slug, signal),
  });

  if (takers.isError) return <p role="alert" className="text-error">{t('challenges:loadError')}</p>;
  if (!takers.data) return null;
  if (takers.data.length === 0) return <p className="text-sub">{t('challenges:noTakers')}</p>;
  return (
    <section aria-label={t('challenges:takers')} className="flex flex-col gap-2">
      <h2 className="text-[1.05rem] font-semibold text-text">{t('challenges:takers')}</h2>
      <ol className="flex flex-col gap-1">
        {takers.data.map((row, i) => (
          <li key={`${row.name}-${i}`} className="flex justify-between gap-4 text-text">
            <span>{row.name}</span>
            <span className="tabular-nums text-sub">{row.wpm.toFixed(0)} wpm</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
