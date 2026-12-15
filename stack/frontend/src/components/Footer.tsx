import { Languages, Palette, WifiOff } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { resolveTheme } from '@/themes/themes';
import { UI_LANGUAGES, useSettings, type UiLanguage } from '@/store/settings';
import { useUi } from '@/store/ui';
import { Kbd } from './Kbd';
import { useOnline } from './useOnline';

const REPO_URL = 'https://github.com/Faikuu/parrotype';

function GitHubMark() {
  return (
    <svg width={18} height={18} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
      <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
    </svg>
  );
}

export function Footer() {
  const { t } = useTranslation();
  const theme = useSettings((s) => s.theme);
  const customTheme = useSettings((s) => s.customTheme);
  const uiLanguage = useSettings((s) => s.uiLanguage);
  const setSetting = useSettings((s) => s.set);
  const openCommandLine = useUi((s) => s.openCommandLine);
  const online = useOnline();

  return (
    <footer className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 pb-6 pt-6 text-[0.85rem] text-sub">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <span className="flex items-center gap-2">
          <Kbd>{t('common:footer.keyRestart')}</Kbd>
          {t('common:footer.restart')}
        </span>
        <span className="flex items-center gap-2">
          <Kbd>{t('common:footer.keyCommands')}</Kbd>
          {t('common:footer.commands')}
        </span>
      </div>
      <div className="flex items-center gap-4">
        {!online && (
          <span role="status" className="flex items-center gap-1.5 text-sub">
            <WifiOff size={14} aria-hidden="true" />
            {t('common:footer.offline')}
          </span>
        )}
        <label
          title={t('common:footer.interfaceLanguage')}
          className="flex items-center gap-1.5 rounded-[6px] px-2 py-1 transition-colors hover:text-text"
        >
          <Languages size={16} aria-hidden="true" />
          <select
            aria-label={t('common:footer.interfaceLanguage')}
            value={uiLanguage}
            onChange={(e) => setSetting('uiLanguage', e.target.value as UiLanguage)}
            className="cursor-pointer bg-transparent text-inherit outline-none"
          >
            {UI_LANGUAGES.map((l) => (
              <option key={l} value={l}>
                {t(`settings:languages.${l}`)}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          title={t('common:footer.themeButton')}
          onClick={() => openCommandLine('theme')}
          className="flex items-center gap-1.5 rounded-[6px] px-2 py-1 transition-colors hover:text-text"
        >
          <Palette size={16} aria-hidden="true" />
          {theme === 'custom' ? t('commands:themeCustom') : resolveTheme(theme, customTheme).name}
        </button>
        <span className="tabular">v2.0.0</span>
        <a
          href={REPO_URL}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={t('common:githubRepo')}
          title={t('common:githubRepo')}
          className="rounded-full p-1 transition-colors hover:text-text"
        >
          <GitHubMark />
        </a>
      </div>
    </footer>
  );
}
