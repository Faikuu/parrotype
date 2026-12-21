import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import '@/i18n';
import { installApi, type MockRequest } from '@/features/admin/testHarness';
import { RaceLegendButton } from './RaceLegendButton';
import { useLegendRun } from './legendSession';

function replay(req: MockRequest) {
  if (req.path !== '/results/7/replay') return undefined;
  return {
    body: {
      result: { id: 7, name: 'kea', mode: 'words', mode2: '25', language: 'en', wpm: 80, rawWpm: 82, accuracy: 98, consistency: 90, durationMs: 30000, createdAt: '2026-12-01T00:00:00.000Z' },
      replay: { v: 1, words: ['alpha', 'beta'], events: [{ t: 0, k: 'c', ch: 'a' }] },
    },
  };
}

beforeEach(() => useLegendRun.getState().take());

describe('RaceLegendButton', () => {
  it('loads the verified replay and starts a race against it', async () => {
    const user = userEvent.setup();
    installApi({ id: 2, name: 'kea', permissions: [] }, [replay]);
    render(<MemoryRouter><RaceLegendButton resultId={7} /></MemoryRouter>);
    await user.click(screen.getByRole('button', { name: 'Race this legend' }));
    await vi.waitFor(() => expect(useLegendRun.getState().run?.words).toEqual(['alpha', 'beta']));
    expect(useLegendRun.getState().run?.mode).toBe('words');
  });
});
