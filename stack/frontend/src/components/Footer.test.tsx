import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@/i18n';
import { useSettings } from '@/store/settings';
import { Footer } from './Footer';

afterEach(() => {
  useSettings.getState().set('uiLanguage', 'en');
});

describe('Footer interface language', () => {
  it('lists every interface language and shows the current one', () => {
    useSettings.getState().set('uiLanguage', 'en');
    render(<Footer />);
    const select = screen.getByRole('combobox', { name: 'Interface language' });
    expect(select).toHaveValue('en');
    expect(screen.getByRole('option', { name: 'English' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Polski' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Deutsch' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Español' })).toBeInTheDocument();
  });

  it('stores the chosen language in the settings', async () => {
    render(<Footer />);
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Interface language' }), 'pl');
    expect(useSettings.getState().uiLanguage).toBe('pl');
  });
});
