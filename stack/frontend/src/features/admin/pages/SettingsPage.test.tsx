import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import '@/i18n';
import type { SystemSetting } from '@/lib/api/types';
import { RequirePermission } from '../components/RequirePermission';
import { installApi, writes, type MockRequest } from '../testHarness';
import SettingsPage from './SettingsPage';

const REGISTRATION: SystemSetting = { key: 'registrationOpen', label: 'Registration open', type: 'boolean', description: 'Allow new sign-ups', default: true, value: true, isDefault: true };
const MAX_PLAYERS: SystemSetting = { key: 'maxRacePlayers', label: 'Players per race', type: 'integer', description: 'Most players in one race', default: 8, value: 8, isDefault: true, min: 2, max: 8 };
const SETTINGS: SystemSetting[] = [REGISTRATION, MAX_PLAYERS];

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <RequirePermission perm="settings.manage">
          <SettingsPage />
        </RequirePermission>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

/** The list of settings, with the current value of `maxRacePlayers` replaced by `current`. */
function settingsRoute(current: SystemSetting) {
  return (req: MockRequest) => {
    if (req.method === 'GET' && req.path === '/admin/settings') {
      return { body: SETTINGS.map((s) => (s.key === current.key ? current : s)) };
    }
    return undefined;
  };
}

const ACTOR = { id: 1, name: 'mod', permissions: ['settings.manage'] };

function rowFor(label: string) {
  const row = screen.getByText(label).closest('tr');
  if (!row) throw new Error(`no row for ${label}`);
  return within(row);
}

describe('SettingsPage', () => {
  it('shows each setting with its allowed range and marks a value at its default', async () => {
    installApi(ACTOR, [settingsRoute(MAX_PLAYERS)]);
    renderPage();
    expect(await screen.findByText('Players per race')).toBeInTheDocument();
    expect(screen.getByText('Allowed: 2 to 8')).toBeInTheDocument();
    expect(screen.getAllByText('Default')).toHaveLength(2);
  });

  it('shows the server message when a save is refused', async () => {
    const user = userEvent.setup();
    installApi(ACTOR, [
      settingsRoute(MAX_PLAYERS),
      (req) =>
        req.method === 'PATCH' && req.path === '/admin/settings/maxRacePlayers'
          ? { status: 400, body: { message: 'Must be at most 8' } }
          : undefined,
    ]);
    renderPage();
    await screen.findByText('Players per race');
    const row = rowFor('Players per race');
    const input = await row.findByRole('spinbutton', { name: 'Players per race' });
    await user.clear(input);
    await user.type(input, '99');
    await user.click(row.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Must be at most 8');
  });

  it('resets a changed setting to its default', async () => {
    const user = userEvent.setup();
    const changed: SystemSetting = { ...MAX_PLAYERS, value: 4, isDefault: false };
    const fn = installApi(ACTOR, [
      settingsRoute(changed),
      (req) =>
        req.method === 'POST' && req.path === '/admin/settings/maxRacePlayers/reset'
          ? { body: MAX_PLAYERS }
          : undefined,
    ]);
    renderPage();
    await screen.findByText('Players per race');
    const row = rowFor('Players per race');
    await user.click(await row.findByRole('button', { name: 'Reset to default' }));
    await waitFor(() =>
      expect(writes(fn)).toContainEqual({ method: 'POST', path: '/admin/settings/maxRacePlayers/reset', body: undefined }),
    );
  });

  it('is not shown to a user without settings.manage', () => {
    installApi({ id: 2, name: 'user', permissions: ['admin.access'] }, [settingsRoute(MAX_PLAYERS)]);
    renderPage();
    expect(screen.queryByText('Players per race')).toBeNull();
  });
});
