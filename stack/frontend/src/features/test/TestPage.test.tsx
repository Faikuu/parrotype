import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import '@/i18n';
import { DEFAULT_SETTINGS, useSettings } from '@/store/settings';
import { useUi } from '@/store/ui';
import TestPage from './TestPage';

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <TestPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  // Logged out: /auth/me returns 401.
  vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(401, { message: 'Unauthorized' })));
  useSettings.setState({
    ...DEFAULT_SETTINGS,
    mode: 'words',
    words: 10,
    punctuation: false,
    numbers: false,
    language: 'en',
    focusMode: false,
    smoothCaret: false,
    caretStyle: 'line',
  });
  useUi.setState({ commandLineOpen: false, customTextOpen: false, isTyping: false });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('TestPage', () => {
  it('colours correct and wrong letters as the user types', async () => {
    const user = userEvent.setup();
    renderPage();

    // Custom text keeps the first word fixed; random words could start with a 1-2 letter word.
    act(() => useSettings.setState({ mode: 'custom', customText: 'parrot echoes words' }));
    const word0 = document.querySelector<HTMLElement>('.word');
    expect(word0).not.toBeNull();
    const target = word0!.textContent ?? '';
    expect(target).toBe('parrot');

    const input = screen.getByRole('textbox', { name: 'Typing input' });
    await user.click(input);

    const wrong = target.charAt(2) === 'z' ? 'q' : 'z';
    await user.keyboard(target.slice(0, 2) + wrong);

    const letters = word0!.querySelectorAll('span');
    expect(letters[0]!.className).toContain('text-text');
    expect(letters[1]!.className).toContain('text-text');
    expect(letters[2]!.className).toContain('text-error');
    expect(document.querySelector('.test-caret')).not.toBeNull();
  });

  it('offers Paste text in custom mode and makes no network call while a custom test is typed', async () => {
    const user = userEvent.setup();
    renderPage();
    act(() => useSettings.setState({ mode: 'custom', customText: 'parrot echoes words' }));
    expect(screen.getByRole('button', { name: 'Paste text' })).toBeInTheDocument();

    const fetchMock = globalThis.fetch as unknown as ReturnType<typeof vi.fn>;
    await act(async () => {});
    fetchMock.mockClear();
    await user.click(screen.getByRole('textbox', { name: 'Typing input' }));
    await user.keyboard('parr');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('races a legend with its ghost shown, even with the ghost setting off', async () => {
    const { legendRunFromReplay, useLegendRun } = await import('@/features/legend/legendSession');
    useSettings.setState({ ghost: false });
    useLegendRun.getState().start(
      legendRunFromReplay({
        result: { id: 9, name: 'kea', mode: 'words', mode2: '10', language: 'en', wpm: 70, rawWpm: 72, accuracy: 97, consistency: 90, durationMs: 20000, createdAt: '2026-12-01T00:00:00.000Z' },
        replay: { v: 1, words: ['legend', 'words'], events: [{ t: 0, k: 'c', ch: 'l' }] },
      } as never)!,
    );
    renderPage();
    await act(async () => {});
    expect(document.querySelector('.test-ghost-caret')).not.toBeNull();
    expect(document.querySelector('.word')?.textContent).toBe('legend');
  });

  it('shows the focus hint when the input is not focused', () => {
    renderPage();
    const input = screen.getByRole('textbox', { name: 'Typing input' });
    act(() => input.blur());
    expect(screen.getByText('Click or start typing to focus')).toBeInTheDocument();
  });

  it('hides the focus hint while the command line or custom text dialog is open', () => {
    renderPage();
    const input = screen.getByRole('textbox', { name: 'Typing input' });
    act(() => input.blur());
    expect(screen.getByText('Click or start typing to focus')).toBeInTheDocument();

    act(() => useUi.setState({ commandLineOpen: true }));
    expect(screen.queryByText('Click or start typing to focus')).toBeNull();

    act(() => useUi.setState({ commandLineOpen: false, customTextOpen: true }));
    expect(screen.queryByText('Click or start typing to focus')).toBeNull();
  });
});
