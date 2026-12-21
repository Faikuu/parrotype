import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/Button';
import { Modal } from '@/components/Modal';
import { formatDateTime } from '@/features/account/format';
import { languageLabel, modeLabel, optionLabel, type Tr } from '@/features/account/labels';
import { adminSeasonsApi, type SeasonInput } from '@/lib/api';
import type { Season, SeasonStatus } from '@/lib/api/types';
import { ActionConfirm } from '../components/ActionConfirm';
import { DataTable, type Column } from '../components/DataTable';
import { Notice } from '../components/Notice';
import { useToast } from '../components/useToast';
import { errorText } from '../errors';
import { usePermissions } from '../usePermissions';

/** The sub-options each mode can rank by. Mirrors the server's board rules (src/seasons/season.schemas.ts). */
const MODE2: Record<SeasonInput['mode'], readonly string[]> = {
  time: ['15', '30', '60', '120'],
  words: ['10', '25', '50', '100'],
  quote: ['short', 'medium', 'long', 'any'],
  pangram: ['1', '3', '5'],
};
const MODES = Object.keys(MODE2) as SeasonInput['mode'][];
const LANGUAGES = ['en', 'pl', 'de', 'es'] as const;
/** The board a new season starts on: the first time option. */
const DEFAULT_MODE2 = '15';

/** A local date and time in the form a datetime-local input takes. */
function toLocalInput(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function SeasonsPage() {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const { can } = usePermissions();
  const lang = i18n.resolvedLanguage ?? 'en';
  const tr: Tr = (k, o) => String(t(k, o));
  const [editing, setEditing] = useState<Season | 'new' | null>(null);
  const toast = useToast();
  const refresh = () => qc.invalidateQueries({ queryKey: ['admin', 'seasons'] });
  const canManage = can('seasons.manage');

  const query = useQuery({
    queryKey: ['admin', 'seasons'],
    queryFn: ({ signal }) => adminSeasonsApi.list({ pageSize: 100 }, signal),
  });

  const transition = useMutation({
    mutationFn: ({ id, action }: { id: number; action: 'start' | 'end' }) =>
      action === 'start' ? adminSeasonsApi.start(id) : adminSeasonsApi.end(id),
    onSuccess: (_s, v) => {
      toast(t(v.action === 'start' ? 'adminSeasons:toast.started' : 'adminSeasons:toast.ended'));
      void refresh();
    },
  });

  const columns: Column<Season>[] = [
    { id: 'name', header: t('adminSeasons:cols.name'), cell: (s) => <span className="font-medium text-text">{s.name}</span> },
    {
      id: 'board',
      header: t('adminSeasons:cols.board'),
      cell: (s) => (
        <span className="text-sub">
          {modeLabel(s.mode, tr)} · {optionLabel(s.mode, s.mode2, tr, lang)} · {languageLabel(s.language)}
        </span>
      ),
    },
    { id: 'status', header: t('adminSeasons:cols.status'), cell: (s) => t(`adminSeasons:status.${s.status as SeasonStatus}`) },
    { id: 'starts', header: t('adminSeasons:cols.starts'), cell: (s) => formatDateTime(s.startsAt, lang) },
    { id: 'ends', header: t('adminSeasons:cols.ends'), cell: (s) => (s.endsAt ? formatDateTime(s.endsAt, lang) : '—') },
    {
      id: 'actions',
      header: t('adminSeasons:cols.actions'),
      align: 'end',
      cell: (s) => {
        const reason = canManage ? null : t('admin:perm.noPermission');
        return (
          <div className="flex items-center justify-end gap-1">
            <Button
              variant="ghost"
              className="px-2.5 py-1 text-[0.85rem]"
              disabled={reason !== null || s.status !== 'scheduled'}
              title={s.status !== 'scheduled' ? t('adminSeasons:lockedHint') : undefined}
              onClick={() => setEditing(s)}
            >
              {t('adminSeasons:edit')}
            </Button>
            {s.status === 'scheduled' && (
              <Button variant="ghost" className="px-2.5 py-1 text-[0.85rem]" disabled={reason !== null || transition.isPending} onClick={() => transition.mutate({ id: s.id, action: 'start' })}>
                {t('adminSeasons:start')}
              </Button>
            )}
            {s.status === 'active' && (
              <Button variant="ghost" className="px-2.5 py-1 text-[0.85rem]" disabled={reason !== null || transition.isPending} onClick={() => transition.mutate({ id: s.id, action: 'end' })}>
                {t('adminSeasons:end')}
              </Button>
            )}
            <ActionConfirm
              label={t('adminSeasons:delete')}
              title={t('adminSeasons:deleteTitle', { name: s.name })}
              body={t('adminSeasons:deleteBody')}
              confirmLabel={t('adminSeasons:deleteConfirm')}
              danger
              disabledReason={reason}
              run={() => adminSeasonsApi.remove(s.id)}
              onDone={() => void refresh()}
              done={t('adminSeasons:toast.deleted')}
              className="px-2.5 py-1 text-[0.85rem]"
            />
          </div>
        );
      },
    },
  ];

  return (
    <section className="space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl text-text">{t('adminSeasons:title')}</h1>
          <p className="mt-1 max-w-prose text-[0.95rem] text-sub">{t('adminSeasons:intro')}</p>
        </div>
        <Button disabled={!canManage} onClick={() => setEditing('new')}>
          {t('adminSeasons:new')}
        </Button>
      </header>
      {query.isError && <Notice>{t('admin:errors.load')}</Notice>}
      {transition.error && <Notice>{errorText(transition.error, t)}</Notice>}
      <DataTable
        caption={t('adminSeasons:title')}
        columns={columns}
        rows={query.data?.items ?? []}
        rowKey={(s) => s.id}
        loading={query.isPending}
        empty={t('adminSeasons:empty')}
        minWidth="min-w-[960px]"
      />
      <Modal
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing === 'new' || editing === null ? t('adminSeasons:new') : t('adminSeasons:edit')}
      >
        {editing !== null && (
          <SeasonForm
            season={editing === 'new' ? null : editing}
            onDone={() => {
              setEditing(null);
              void refresh();
            }}
          />
        )}
      </Modal>
    </section>
  );
}

function SeasonForm({ season, onDone }: { season: Season | null; onDone: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const [name, setName] = useState(season?.name ?? '');
  const [mode, setMode] = useState<SeasonInput['mode']>((season?.mode as SeasonInput['mode']) ?? 'time');
  const [mode2, setMode2] = useState(season?.mode2 ?? DEFAULT_MODE2);
  const [language, setLanguage] = useState<string>(season?.language ?? 'en');
  const [startsAt, setStartsAt] = useState(season ? toLocalInput(season.startsAt) : toLocalInput(new Date(Date.now() + 3600_000).toISOString()));
  const [endsAt, setEndsAt] = useState(toLocalInput(season?.endsAt ?? null));

  const mutation = useMutation({
    mutationFn: () => {
      const input = {
        name: name.trim(),
        mode,
        mode2,
        language: language as SeasonInput['language'],
        startsAt: new Date(startsAt).toISOString(),
        endsAt: endsAt ? new Date(endsAt).toISOString() : null,
      };
      return season ? adminSeasonsApi.update(season.id, input) : adminSeasonsApi.create(input);
    },
    onSuccess: () => {
      toast(t(season ? 'adminSeasons:toast.saved' : 'adminSeasons:toast.created'));
      onDone();
    },
  });

  function changeMode(next: SeasonInput['mode']) {
    setMode(next);
    setMode2(MODE2[next][0] ?? '');
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim() || !startsAt || mutation.isPending) return;
    mutation.mutate();
  }

  return (
    <form className="flex flex-col gap-3" onSubmit={submit}>
      <label className="flex flex-col gap-1 text-[0.9rem] text-sub">
        {t('adminSeasons:form.name')}
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} className="h-9 rounded-[6px] bg-bg px-3 text-text" />
      </label>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <label className="flex flex-col gap-1 text-[0.9rem] text-sub">
          {t('adminSeasons:form.mode')}
          <select value={mode} onChange={(e) => changeMode(e.target.value as SeasonInput['mode'])} className="h-9 rounded-[6px] bg-bg px-2 text-text">
            {MODES.map((m) => (
              <option key={m} value={m}>
                {modeLabel(m, (k, o) => String(t(k, o)))}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-[0.9rem] text-sub">
          {t('adminSeasons:form.mode2')}
          <select value={mode2} onChange={(e) => setMode2(e.target.value)} className="h-9 rounded-[6px] bg-bg px-2 text-text">
            {MODE2[mode].map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-[0.9rem] text-sub">
          {t('adminSeasons:form.language')}
          <select value={language} onChange={(e) => setLanguage(e.target.value)} className="h-9 rounded-[6px] bg-bg px-2 text-text">
            {LANGUAGES.map((l) => (
              <option key={l} value={l}>
                {languageLabel(l)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-[0.9rem] text-sub">
          {t('adminSeasons:form.startsAt')}
          <input type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} className="h-9 rounded-[6px] bg-bg px-2 text-text" />
        </label>
        <label className="flex flex-col gap-1 text-[0.9rem] text-sub">
          {t('adminSeasons:form.endsAt')}
          <input type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} className="h-9 rounded-[6px] bg-bg px-2 text-text" />
        </label>
      </div>
      {mutation.error && <Notice>{errorText(mutation.error, t)}</Notice>}
      <div className="flex justify-end gap-2">
        <Button type="submit" disabled={!name.trim() || !startsAt || mutation.isPending}>
          {t(season ? 'adminSeasons:form.save' : 'adminSeasons:form.create')}
        </Button>
      </div>
    </form>
  );
}
