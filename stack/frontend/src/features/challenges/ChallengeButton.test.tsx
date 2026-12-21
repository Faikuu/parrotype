import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import '@/i18n';
import { ChallengeButton } from './ChallengeButton';
import { DEFAULT_SETTINGS, selectTestConfig } from '@/store/settings';

const config = (mode: 'custom' | 'words') => selectTestConfig({ ...DEFAULT_SETTINGS, mode, words: 25 });

function renderButton(mode: 'custom' | 'words', signedIn: boolean) {
  return render(
    <MemoryRouter>
      <ChallengeButton config={config(mode)} date="2026-12-21" signedIn={signedIn} />
    </MemoryRouter>,
  );
}

describe('ChallengeButton', () => {
  it('is absent for a custom text test', () => {
    renderButton('custom', true);
    expect(screen.queryByRole('button', { name: 'Challenge a friend' })).toBeNull();
  });

  it('is offered for a built-in words test to a signed-in user', () => {
    renderButton('words', true);
    expect(screen.getByRole('button', { name: 'Challenge a friend' })).toBeEnabled();
  });

  it('asks a guest to sign in instead', () => {
    renderButton('words', false);
    expect(screen.getByRole('link', { name: 'Sign in to challenge a friend' })).toBeInTheDocument();
  });
});
