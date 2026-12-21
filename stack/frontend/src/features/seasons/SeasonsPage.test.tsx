import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import '@/i18n';
import { installApi, type MockRequest } from '@/features/admin/testHarness';
import SeasonsPage from './SeasonsPage';

const season = (slug: string, name: string, status: string) => ({
  id: 1, slug, name, mode: 'time', mode2: '60', language: 'en',
  startsAt: '2026-01-01T00:00:00.000Z', endsAt: null, status,
});

function listing(req: MockRequest) {
  if (req.path !== '/seasons') return undefined;
  return {
    body: {
      current: season('winter-2026', 'Winter 2026', 'active'),
      upcoming: [season('spring-2027', 'Spring 2027', 'scheduled')],
      past: [season('autumn-2026', 'Autumn 2026', 'ended')],
    },
  };
}

describe('SeasonsPage', () => {
  it('shows the current season first, then upcoming and past', async () => {
    installApi(null, [listing]);
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <SeasonsPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    const current = await screen.findByRole('region', { name: 'Running now' });
    const upcoming = screen.getByRole('region', { name: 'Coming up' });
    const past = screen.getByRole('region', { name: 'Past seasons' });
    expect(current.compareDocumentPosition(upcoming) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(upcoming.compareDocumentPosition(past) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(current).toHaveTextContent('Winter 2026');
  });
});
