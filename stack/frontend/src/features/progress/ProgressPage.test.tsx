import { render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import '@/i18n';
import { installApi, type MockRequest } from '@/features/admin/testHarness';
import { useKeyStats } from '@/store/keyStats';
import ProgressPage from './ProgressPage';

vi.mock('react-chartjs-2', () => ({ Line: () => null }));

function report(wpmChange: number | null) {
  return (req: MockRequest) => {
    if (req.path !== '/reports/progress') return undefined;
    return {
      body: {
        month: '2026-11', tests: 12, totalTimeMs: 720_000, weeklyMedianWpm: [{ week: '2026-11-02', medianWpm: 80 }],
        wpmChange, averageAccuracy: 96.2, averageConsistency: 90, personalBests: [],
        modes: { time: 12 }, languages: { en: 12 },
      },
    };
  };
}

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <ProgressPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => useKeyStats.setState({ byLanguage: {} }));

describe('ProgressPage', () => {
  it('says there is no earlier month to compare when wpmChange is null', async () => {
    installApi({ id: 2, name: 'kea', permissions: [] }, [report(null)]);
    renderPage();
    expect(await screen.findByText('No earlier month to compare.')).toBeInTheDocument();
  });

  it('shows the change from last month with its sign', async () => {
    installApi({ id: 2, name: 'kea', permissions: [] }, [report(12.5)]);
    renderPage();
    expect(await screen.findByText(/\+12\.5/)).toBeInTheDocument();
  });

  it('lists letter insights only for letters with at least eight samples, and says they stay on this device', async () => {
    useKeyStats.setState({ byLanguage: { en: { e: { hits: 40, misses: 2 }, q: { hits: 3, misses: 2 } } } });
    installApi({ id: 2, name: 'kea', permissions: [] }, [report(null)]);
    renderPage();
    const list = await screen.findByRole('list', { name: 'Letters, weakest first' });
    expect(within(list).getByText('e')).toBeInTheDocument();
    expect(within(list).queryByText('q')).toBeNull();
    expect(screen.getByText('Computed on this device from your local practice data.')).toBeInTheDocument();
  });
});
