import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import '@/i18n';
import type { Season } from '@/lib/api/types';
import { installApi, writes } from '../testHarness';
import SeasonsPage from './SeasonsPage';

const SEASONS: Season[] = [
  { id: 1, slug: 'spring', name: 'Spring', mode: 'time', mode2: '60', language: 'en', startsAt: '2026-12-01T00:00:00Z', endsAt: null, status: 'active' },
  { id: 2, slug: 'winter', name: 'Winter', mode: 'words', mode2: '25', language: 'en', startsAt: '2027-01-01T00:00:00Z', endsAt: null, status: 'scheduled' },
];

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <SeasonsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function api(extra: Parameters<typeof installApi>[1] = []) {
  return installApi({ id: 2, name: 'kea', permissions: ['seasons.manage'] }, [
    (req) =>
      req.method === 'GET' && req.path === '/admin/seasons'
        ? { body: { items: SEASONS, total: 2, page: 1, pageSize: 25 } }
        : undefined,
    ...extra,
  ]);
}

const row = (name: string) => within(screen.getByText(name).closest('tr') as HTMLElement);

describe('SeasonsPage', () => {
  it('lets a scheduled season be edited, but not a running one', async () => {
    api();
    renderPage();
    expect(await screen.findByText('Winter')).toBeInTheDocument();
    expect(row('Spring').getByRole('button', { name: 'Edit' })).toBeDisabled();
    expect(row('Winter').getByRole('button', { name: 'Edit' })).toBeEnabled();
  });

  it('starts a scheduled season', async () => {
    const user = userEvent.setup();
    const fn = api([
      (req) => (req.method === 'POST' && req.path === '/admin/seasons/2/start' ? { body: { ...SEASONS[1], status: 'active' } } : undefined),
    ]);
    renderPage();
    await screen.findByText('Winter');
    await user.click(row('Winter').getByRole('button', { name: 'Start' }));
    await waitFor(() => expect(writes(fn)).toContainEqual({ method: 'POST', path: '/admin/seasons/2/start', body: undefined }));
  });

  it('creates a season from the form with the chosen board', async () => {
    const user = userEvent.setup();
    const fn = api([
      (req) => (req.method === 'POST' && req.path === '/admin/seasons' ? { body: SEASONS[1] } : undefined),
    ]);
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'New season' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText('Name'), 'Autumn');
    fireEvent.change(within(dialog).getByLabelText('Starts'), { target: { value: '2027-02-01T10:00' } });
    await user.click(within(dialog).getByRole('button', { name: 'Create season' }));
    await waitFor(() => {
      const posts = writes(fn).filter((w) => w.method === 'POST' && w.path === '/admin/seasons');
      expect(posts).toHaveLength(1);
      expect(posts[0]?.body).toEqual(expect.objectContaining({ name: 'Autumn', mode: 'time', mode2: '15', language: 'en' }));
    });
  });
});
