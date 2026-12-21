import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { formatDate } from '@/features/account/format';
import { languageLabel } from '@/features/account/labels';
import { adminChallengesApi, challengesApi } from '@/lib/api';
import type { AdminChallenge } from '@/lib/api/types';
import { ActionConfirm } from '../components/ActionConfirm';
import { DataTable, type Column } from '../components/DataTable';
import { Notice } from '../components/Notice';
import { SearchInput } from '../components/SearchInput';
import { Toolbar } from '../components/Toolbar';
import { Tip } from '../components/Tip';
import { errorText } from '../errors';
import { pageNumber, useUrlState } from '../useUrlState';
import { usePermissions } from '../usePermissions';

const PAGE_SIZE = 25;
const DEFAULTS = { q: '', page: '1' } as const;
type Key = keyof typeof DEFAULTS;

/** Every challenge, with its creator, takes and expiry. Moderators can delete one; its link stops working. */
export default function ChallengesPage() {
  const { t, i18n } = useTranslation();
  const { can } = usePermissions();
  const qc = useQueryClient();
  const lang = i18n.resolvedLanguage ?? 'en';
  const { values, update } = useUrlState<Key>(DEFAULTS);
  const page = pageNumber(values.page);
  const canManage = can('challenges.manage');
  const manageReason = canManage ? null : t('admin:perm.noPermission');

  const query = useQuery({
    queryKey: ['admin', 'challenges', { q: values.q, page }],
    queryFn: ({ signal }) => adminChallengesApi.list({ q: values.q || undefined, page, pageSize: PAGE_SIZE }, signal),
    placeholderData: (prev) => prev,
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ['admin', 'challenges'] });

  const columns: Column<AdminChallenge>[] = [
    { id: 'slug', header: t('adminChallenges:cols.slug'), cell: (c) => <span className="font-mono text-text">{c.slug}</span> },
    {
      id: 'creator',
      header: t('adminChallenges:cols.creator'),
      cell: (c) => <span className="text-sub">{c.creator ?? t('adminChallenges:noCreator')}</span>,
    },
    { id: 'board', header: t('adminChallenges:cols.board'), cell: (c) => <span className="text-sub">{c.mode} · {c.mode2} · {languageLabel(c.language)}</span> },
    { id: 'takes', header: t('adminChallenges:cols.takes'), align: 'end', cell: (c) => c.takes },
    { id: 'expires', header: t('adminChallenges:cols.expires'), cell: (c) => formatDate(c.expiresAt, lang) },
    {
      id: 'status',
      header: t('adminChallenges:cols.status'),
      cell: (c) => {
        if (c.deletedAt) return t('adminChallenges:status.deleted');
        return new Date(c.expiresAt).getTime() < Date.now() ? t('adminChallenges:status.expired') : t('adminChallenges:status.open');
      },
    },
    {
      id: 'actions',
      header: t('adminChallenges:cols.actions'),
      align: 'end',
      cell: (c) => (
        <Tip reason={manageReason}>
          <ActionConfirm
            label={t('adminChallenges:delete')}
            title={t('adminChallenges:deleteTitle', { slug: c.slug })}
            body={t('adminChallenges:deleteBody')}
            confirmLabel={t('adminChallenges:deleteConfirm')}
            danger
            disabledReason={manageReason ?? (c.deletedAt ? t('adminChallenges:status.deleted') : null)}
            run={() => challengesApi.remove(c.id)}
            onDone={() => void refresh()}
            done={t('adminChallenges:toast.deleted')}
            className="px-2.5 py-1 text-[0.85rem]"
          />
        </Tip>
      ),
    },
  ];

  return (
    <section className="space-y-4">
      <header>
        <h1 className="font-display text-2xl text-text">{t('adminChallenges:title')}</h1>
        <p className="mt-1 max-w-prose text-[0.95rem] text-sub">{t('adminChallenges:intro')}</p>
      </header>
      <Toolbar label={t('adminChallenges:searchLabel')}>
        <SearchInput
          value={values.q}
          onCommit={(q) => update({ q, page: '1' })}
          label={t('adminChallenges:searchLabel')}
          placeholder={t('adminChallenges:search')}
        />
      </Toolbar>
      {query.isError && <Notice>{errorText(query.error, t)}</Notice>}
      <DataTable
        caption={t('adminChallenges:title')}
        columns={columns}
        rows={query.data?.items ?? []}
        rowKey={(c) => c.id}
        loading={query.isPending}
        empty={t('adminChallenges:empty')}
        pagination={query.data ? { page, pageSize: PAGE_SIZE, total: query.data.total, onPageChange: (p) => update({ page: String(p) }) } : undefined}
        minWidth="min-w-[860px]"
      />
    </section>
  );
}
