import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { useAuth } from '@/features/auth/useAuth';
import { useBigramStats } from '@/store/bigramStats';
import { useKeyStats } from '@/store/keyStats';
import { selectTestConfig, useSettings } from '@/store/settings';
import { warmupApi } from '@/lib/api';
import { buildWarmupPlan } from './warmupPlan';
import { useWarmupRun } from './warmupRun';
import { localStreak, useWarmupLocal } from './warmupLocal';
import { utcDateString } from '@/lib/text/daily';

/** The warm-up: a streak and a start button. The test itself runs on the test page (see useTypingTest). */
export default function WarmupPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const today = utcDateString();
  const localDays = useWarmupLocal((s) => s.days);

  const streak = useQuery({
    queryKey: ['warmup', 'streak'],
    queryFn: ({ signal }) => warmupApi.streak(signal),
    enabled: Boolean(user),
  });

  function start() {
    const lang = selectTestConfig(useSettings.getState()).language;
    const plan = buildWarmupPlan(
      useKeyStats.getState().byLanguage[lang] ?? {},
      useBigramStats.getState().byLanguage[lang] ?? {},
      lang,
    );
    // The test page builds its next test on mount and takes these words then.
    useWarmupRun.getState().start(plan);
    navigate('/');
  }

  const local = localStreak(localDays, today);
  const shown = user ? streak.data : undefined;

  return (
    <div className="flex flex-col gap-10 pb-16 pt-10">
      <header className="flex flex-col gap-2">
        <h1 className="text-[1.6rem] font-semibold text-text">{t('warmup:title')}</h1>
        <p className="max-w-[60ch] text-sub">{t('warmup:intro')}</p>
      </header>

      <section className="flex flex-col gap-3">
        {user ? (
          streak.isError ? (
            <p role="alert" className="text-error">{t('warmup:loadError')}</p>
          ) : shown ? (
            <>
              <p className="text-text">{t('warmup:streak', { current: shown.current, longest: shown.longest })}</p>
              <p className="text-sub">{shown.today ? t('warmup:today') : t('warmup:notToday')}</p>
            </>
          ) : (
            <p className="text-sub">{t('common:loading')}</p>
          )
        ) : (
          <>
            <p className="text-text">{t('warmup:guestStreak', { current: local.current })}</p>
            <p className="text-sub" data-testid="guest-streak-note">{t('warmup:notSaved')}</p>
          </>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <p className="max-w-[60ch] text-sub">{t('warmup:plan')}</p>
        <button
          type="button"
          onClick={start}
          className="self-start rounded-md border border-line px-4 py-2 text-text hover:bg-surface"
        >
          {t('warmup:start')}
        </button>
      </section>
    </div>
  );
}
