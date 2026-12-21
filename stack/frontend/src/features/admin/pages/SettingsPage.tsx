import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/Button';
import { settingsApi } from '@/lib/api';
import type { SystemSetting } from '@/lib/api/types';
import { Notice } from '../components/Notice';
import { errorText, loadErrorText } from '../errors';

/** Every system setting, with an editor by type, its default and a reset. */
export default function SettingsPage() {
  const { t } = useTranslation();
  const query = useQuery({
    queryKey: ['admin', 'settings'],
    queryFn: ({ signal }) => settingsApi.list(signal),
  });

  return (
    <section className="space-y-4">
      <header>
        <h1 className="font-display text-2xl text-text">{t('adminSettings:title')}</h1>
        <p className="mt-1 max-w-prose text-[0.95rem] text-sub">{t('adminSettings:intro')}</p>
      </header>
      {query.isError && <Notice>{loadErrorText(query.error, t)}</Notice>}
      {query.data && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-[0.95rem]">
            <thead className="text-sub">
              <tr>
                <th className="px-3 py-2 font-medium">{t('adminSettings:setting')}</th>
                <th className="px-3 py-2 font-medium">{t('adminSettings:value')}</th>
                <th className="px-3 py-2 font-medium" />
              </tr>
            </thead>
            <tbody>
              {query.data.map((s) => (
                <SettingRow key={s.key} setting={s} />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function SettingRow({ setting }: { setting: SystemSetting }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [draft, setDraft] = useState<boolean | number>(setting.value);
  const refresh = () => qc.invalidateQueries({ queryKey: ['admin', 'settings'] });

  const save = useMutation({
    mutationFn: () => settingsApi.update(setting.key, draft),
    onSuccess: () => void refresh(),
  });
  const reset = useMutation({
    mutationFn: () => settingsApi.reset(setting.key),
    onSuccess: () => {
      setDraft(setting.default);
      void refresh();
    },
  });

  const busy = save.isPending || reset.isPending;
  const unchanged = draft === setting.value;
  const error = save.error ?? reset.error;

  return (
    <tr className="border-t border-line align-top">
      <td className="px-3 py-3">
        <div className="font-medium text-text">{setting.label}</div>
        <div className="text-[0.85rem] text-sub">{setting.description}</div>
        {setting.type === 'integer' && setting.min !== undefined && setting.max !== undefined && (
          <div className="text-[0.8rem] text-sub">{t('adminSettings:range', { min: setting.min, max: setting.max })}</div>
        )}
      </td>
      <td className="px-3 py-3">
        {setting.type === 'boolean' ? (
          <input
            type="checkbox"
            role="switch"
            aria-label={setting.label}
            checked={draft === true}
            onChange={(e) => setDraft(e.target.checked)}
            className="h-5 w-9 accent-accent"
          />
        ) : (
          <input
            type="number"
            aria-label={setting.label}
            min={setting.min}
            max={setting.max}
            value={typeof draft === 'number' ? draft : ''}
            onChange={(e) => setDraft(Number(e.target.value))}
            className="w-24 rounded-md border border-line bg-bg px-2 py-1 text-text"
          />
        )}
        <div className="mt-1 text-[0.8rem] text-sub">
          {setting.isDefault ? t('adminSettings:isDefault') : t('adminSettings:changed')}
        </div>
        {error && <Notice className="mt-2">{errorText(error, t)}</Notice>}
      </td>
      <td className="px-3 py-3">
        <div className="flex items-center justify-end gap-2">
          <Button variant="ghost" className="px-2.5 py-1 text-[0.85rem]" disabled={busy || unchanged} onClick={() => save.mutate()}>
            {t('adminSettings:save')}
          </Button>
          {!setting.isDefault && (
            <Button variant="ghost" className="px-2.5 py-1 text-[0.85rem]" disabled={busy} onClick={() => reset.mutate()}>
              {t('adminSettings:reset')}
            </Button>
          )}
        </div>
      </td>
    </tr>
  );
}
