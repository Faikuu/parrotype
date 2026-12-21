import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router';
import '@/i18n';
import { installApi, type MockRequest } from '@/features/admin/testHarness';
import ChallengePage from './ChallengePage';
import { useChallengeRun } from './challengeRun';

const SLUG = 'abc1234567';
const future = new Date(Date.now() + 86_400_000).toISOString();

function view(req: MockRequest) {
  if (req.path !== `/challenges/${SLUG}`) return undefined;
  return {
    body: {
      slug: SLUG,
      mode: 'words',
      mode2: '25',
      language: 'en',
      text: { words: ['alpha', 'beta', 'gamma'], mode2: '25' },
      creator: 'kea',
      scoreToBeat: 60,
      createdAt: new Date().toISOString(),
      expiresAt: future,
      takeable: true,
    },
  };
}

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[`/challenge/${SLUG}`]}>
        <Routes>
          <Route path="/challenge/:slug" element={<ChallengePage />} />
          <Route path="/" element={<p>test page</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => useChallengeRun.getState().take());

describe('ChallengePage', () => {
  it('asks a signed-out visitor to sign in, with no take button', async () => {
    installApi(null, [view]);
    renderPage();
    expect(await screen.findByRole('link', { name: 'Sign in to take this challenge' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Take challenge' })).toBeNull();
  });

  it('a signed-in taker runs the challenge with its own words', async () => {
    const user = userEvent.setup();
    installApi({ id: 2, name: 'kea', permissions: [] }, [view]);
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Take challenge' }));
    const run = useChallengeRun.getState().take();
    expect(run?.slug).toBe(SLUG);
    expect(run?.words).toEqual(['alpha', 'beta', 'gamma']);
    expect(run?.mode).toBe('words');
  });

  it('shows the score to beat and the creator', async () => {
    installApi(null, [view]);
    renderPage();
    expect(await screen.findByText('Score to beat: 60 wpm')).toBeInTheDocument();
    expect(screen.getByText(/kea/)).toBeInTheDocument();
    expect(screen.getByText('alpha beta gamma')).toBeInTheDocument();
  });
});
