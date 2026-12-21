import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router';
import { ApiError, challengesApi } from '@/lib/api';
import { useAuth } from '@/features/auth/useAuth';
import { utcDateString } from '@/lib/text/daily';
import { ChallengeTakers } from './ChallengeTakers';
import { useChallengeRun } from './challengeRun';

/** A shared challenge: its text, creator and score to beat. Signed-in users can take it (2.6). */
export default function ChallengePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { slug = '' } = useParams();
  const { user } = useAuth();
  const challenge = useQuery({
    queryKey: ['challenge', slug],
    queryFn: ({ signal }) => challengesApi.get(slug, signal),
    retry: false,
  });

  if (challenge.isError) {
    const notFound = challenge.error instanceof ApiError && challenge.error.status === 404;
    return <p role="alert" className="pt-10 text-error">{notFound ? t('challenges:notFound') : t('challenges:loadError')}</p>;
  }
  if (!challenge.data) return <p className="pt-10 text-sub">{t('common:loading')}</p>;

  const c = challenge.data;
  const expired = Date.parse(c.expiresAt) <= Date.now();
  // A daily challenge is the text of one day: it can be taken only on that day (the server checks the date).
  const wrongDay = c.mode === 'daily' && c.mode2 !== utcDateString();
  const takeable = Boolean(user) && c.takeable && !expired && !wrongDay;

  function take() {
    useChallengeRun.getState().start({
      slug: c.slug,
      mode: c.mode as 'time' | 'words' | 'quote' | 'daily' | 'code',
      mode2: c.mode2,
      language: c.language as 'en' | 'pl' | 'de' | 'es',
      words: c.text.words,
      ...(c.text.breaks ? { breaks: c.text.breaks } : {}),
      ...(c.text.indent ? { indent: c.text.indent } : {}),
    });
    navigate('/');
  }

  return (
    <div className="flex flex-col gap-8 pb-16 pt-10">
      <header className="flex flex-col gap-2">
        <h1 className="text-[1.6rem] font-semibold text-text">{t('challenges:title')}</h1>
        <p className="text-sub">{t('challenges:by', { name: c.creator })}</p>
        {c.scoreToBeat !== null ? (
          <p className="text-text">{t('challenges:scoreToBeat', { wpm: c.scoreToBeat })}</p>
        ) : null}
        <p className="text-sub">{t('challenges:expires', { when: new Date(c.expiresAt).toLocaleString() })}</p>
      </header>

      <p className="max-w-[70ch] break-words text-text [font-family:var(--font-test)]">{c.text.words.join(' ')}</p>

      <section className="flex flex-col gap-3">
        {expired ? <p className="text-sub">{t('challenges:expired')}</p> : null}
        {wrongDay ? <p className="text-sub">{t('challenges:wrongDay')}</p> : null}
        {!user ? (
          <Link to="/login" className="self-start text-text underline">
            {t('challenges:signInToTake')}
          </Link>
        ) : takeable ? (
          <button
            type="button"
            onClick={take}
            className="self-start rounded-md border border-line px-4 py-2 text-text hover:bg-surface"
          >
            {t('challenges:take')}
          </button>
        ) : null}
      </section>

      <ChallengeTakers slug={c.slug} />
    </div>
  );
}
