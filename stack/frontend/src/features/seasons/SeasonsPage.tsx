import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { seasonsApi, type Season } from '@/lib/api';
import { formatDate } from '@/features/account/format';
import { useSettings } from '@/store/settings';

/** The seasons: the running one first, then the coming ones, then the past ones. Each opens its board (2.6). */
export default function SeasonsPage() {
  const { t } = useTranslation();
  const lang = useSettings((s) => s.uiLanguage);
  const query = useQuery({ queryKey: ['seasons'], queryFn: ({ signal }) => seasonsApi.list(signal) });

  if (query.isError) return <p role="alert" className="pt-10 text-error">{t('seasons:loadError')}</p>;
  if (!query.data) return <p className="pt-10 text-sub">{t('common:loading')}</p>;

  const { current, upcoming, past } = query.data;

  function row(s: Season) {
    return (
      <li key={s.slug} className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
        <div className="flex flex-col gap-1">
          <Link to={`/seasons/${encodeURIComponent(s.slug)}`} className="text-text underline-offset-4 hover:underline">
            {s.name}
          </Link>
          <span className="text-[0.9rem] text-sub">
            {formatDate(s.startsAt, lang)}
            {s.endsAt ? ` – ${formatDate(s.endsAt, lang)}` : ''}
          </span>
        </div>
        <span className="text-[0.9rem] text-sub">{t(`seasons:mode.${s.mode}`)} · {s.mode2} · {s.language}</span>
      </li>
    );
  }

  return (
    <div className="flex flex-col gap-10 pb-16 pt-10">
      <header className="flex flex-col gap-2">
        <h1 className="text-[1.6rem] font-semibold text-text">{t('seasons:title')}</h1>
        <p className="max-w-[60ch] text-sub">{t('seasons:intro')}</p>
      </header>

      <section aria-label={t('seasons:current')} className="flex flex-col gap-3">
        <h2 className="text-[1.1rem] font-semibold text-text">{t('seasons:current')}</h2>
        {current ? (
          <ul className="flex flex-col gap-3 rounded-md border border-line p-4">{row(current)}</ul>
        ) : (
          <p className="text-sub">{t('seasons:none')}</p>
        )}
      </section>

      <section aria-label={t('seasons:upcoming')} className="flex flex-col gap-3">
        <h2 className="text-[1.1rem] font-semibold text-text">{t('seasons:upcoming')}</h2>
        <ul className="flex flex-col gap-3">{upcoming.map(row)}</ul>
      </section>

      <section aria-label={t('seasons:past')} className="flex flex-col gap-3">
        <h2 className="text-[1.1rem] font-semibold text-text">{t('seasons:past')}</h2>
        <ul className="flex flex-col gap-3">{past.map(row)}</ul>
      </section>
    </div>
  );
}
