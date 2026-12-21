import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import '@/i18n';
import type { AdminChallenge } from '@/lib/api/types';
import { installApi, writes } from '../testHarness';
import ChallengesPage from './ChallengesPage';

const CHALLENGES: AdminChallenge[] = [
  { id: 5, slug: 'abc123', creator: 'kea', mode: 'words', mode2: '25', language: 'en', createdAt: '2026-12-01T00:00:00Z', expiresAt: '2027-01-01T00:00:00Z', deletedAt: null, takes: 3 },
  { id: 6, slug: 'old', creator: null, mode: 'time', mode2: '60', language: 'en', createdAt: '2026-01-01T00:00:00Z', expiresAt: '2026-02-01T00:00:00Z', deletedAt: '2026-03-01T00:00:00Z', takes: 0 },
];

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <ChallengesPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const row = (slug: string) => within(screen.getByText(slug).closest('tr') as HTMLElement);

describe('ChallengesPage', () => {
  it('shows each challenge with its creator and status', async () => {
    installApi({ id: 2, name: 'kea', permissions: ['challenges.manage'] }, [
      (req) => (req.method === 'GET' && req.path === '/admin/challenges' ? { body: { items: CHALLENGES, total: 2, page: 1, pageSize: 25 } } : undefined),
    ]);
    renderPage();
    expect(await screen.findByText('abc123')).toBeInTheDocument();
    expect(row('abc123').getByText('kea')).toBeInTheDocument();
    expect(row('old').getByText('Deleted account')).toBeInTheDocument();
    expect(row('old').getByText('Deleted')).toBeInTheDocument();
  });

  it('deletes a challenge after confirmation', async () => {
    const user = userEvent.setup();
    const fn = installApi({ id: 2, name: 'kea', permissions: ['challenges.manage'] }, [
      (req) => (req.method === 'GET' && req.path === '/admin/challenges' ? { body: { items: CHALLENGES, total: 2, page: 1, pageSize: 25 } } : undefined),
      (req) => (req.method === 'DELETE' && req.path === '/challenges/5' ? { body: { ok: true } } : undefined),
    ]);
    renderPage();
    await screen.findByText('abc123');
    await user.click(row('abc123').getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete challenge abc123?' });
    await user.click(within(dialog).getByRole('button', { name: 'Delete challenge' }));
    await waitFor(() => expect(writes(fn)).toContainEqual({ method: 'DELETE', path: '/challenges/5', body: undefined }));
  });
});
