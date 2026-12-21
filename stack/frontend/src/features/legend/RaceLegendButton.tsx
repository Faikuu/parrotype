import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { resultsApi } from '@/lib/api';
import { legendRunFromReplay, useLegendRun } from './legendSession';

/** Races a verified leaderboard result: loads its replay and opens the test page against it (2.6). */
export function RaceLegendButton({ resultId }: { resultId: number }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function race() {
    setBusy(true);
    setMessage(null);
    try {
      const dto = await resultsApi.replay(resultId);
      const run = legendRunFromReplay(dto);
      if (!run) {
        setMessage(t('legend:cannotRace'));
        return;
      }
      useLegendRun.getState().start(run);
      navigate('/');
    } catch {
      setMessage(t('legend:loadError'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="inline-flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={() => void race()}
        disabled={busy}
        className="text-[0.95rem] text-sub underline-offset-4 hover:text-text hover:underline disabled:opacity-50"
      >
        {t('legend:race')}
      </button>
      {message ? <span role="alert" className="text-[0.85rem] text-error">{message}</span> : null}
    </span>
  );
}
