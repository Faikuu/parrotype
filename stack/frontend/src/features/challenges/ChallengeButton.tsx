import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { challengesApi, ApiError, type ChallengeCreateInput } from '@/lib/api';
import { mode2Of } from '@/features/test/resultPayload';
import type { TestConfig } from '@/lib/engine';

/** Built-in modes only: a custom text is never sent to the server, so it cannot be a challenge (2.6). */
const CHALLENGEABLE = new Set(['time', 'words', 'quote', 'daily', 'code']);

/** Creates a challenge from a finished test and shows its link to copy. Shown on the results screen. */
export function ChallengeButton({ config, date, signedIn }: { config: TestConfig; date: string; signedIn: boolean }) {
  const { t } = useTranslation();
  const [state, setState] = useState<{ status: 'idle' | 'busy' | 'done' | 'error'; slug?: string; message?: string }>({ status: 'idle' });

  if (!CHALLENGEABLE.has(config.mode)) return null;

  async function create() {
    setState({ status: 'busy' });
    const input: ChallengeCreateInput = {
      mode: config.mode as ChallengeCreateInput['mode'],
      mode2: mode2Of(config, date),
      language: config.mode === 'code' ? 'en' : config.language,
      ...(config.mode === 'code' ? { codeLanguage: config.codeLanguage } : {}),
    };
    try {
      const created = await challengesApi.create(input);
      setState({ status: 'done', slug: created.slug });
    } catch (err) {
      setState({ status: 'error', message: err instanceof ApiError ? err.message : t('challenges:createFailed') });
    }
  }

  if (!signedIn) {
    return (
      <Link to="/login" className="text-[0.95rem] text-sub hover:text-text">
        {t('challenges:signIn')}
      </Link>
    );
  }

  if (state.status === 'done' && state.slug) {
    const url = `${window.location.origin}/challenge/${state.slug}`;
    return (
      <div className="flex flex-col gap-2">
        <p className="text-[0.95rem] text-text">{t('challenges:shared')}</p>
        <code className="break-all text-[0.9rem] text-sub">{url}</code>
        <button
          type="button"
          onClick={() => void navigator.clipboard?.writeText(url)}
          className="self-start rounded-md border border-line px-3 py-1.5 text-text hover:bg-surface"
        >
          {t('challenges:copy')}
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        onClick={() => void create()}
        disabled={state.status === 'busy'}
        className="self-start rounded-md border border-line px-3 py-1.5 text-text hover:bg-surface disabled:opacity-50"
      >
        {t('challenges:button')}
      </button>
      {state.status === 'error' ? (
        <p role="alert" className="text-[0.9rem] text-error">{state.message}</p>
      ) : null}
    </div>
  );
}
