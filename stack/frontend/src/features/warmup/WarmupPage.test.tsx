import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import '@/i18n';
import { installApi } from '@/features/admin/testHarness';
import WarmupPage from './WarmupPage';

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <WarmupPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('WarmupPage', () => {
  it('labels a guest streak as not saved', async () => {
    installApi(null);
    renderPage();
    expect(await screen.findByText(/not saved/i)).toBeInTheDocument();
  });

  it('offers to start the warm-up', async () => {
    installApi(null);
    renderPage();
    expect(await screen.findByRole('button', { name: /start warm-up/i })).toBeEnabled();
  });
});
