import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { useSettings } from '@/store/settings';
import en from './en.json';
import de from './de.json';
import es from './es.json';
import pl from './pl.json';
import { testLocale } from '@/features/test/locale';
import { pagesLocale } from '@/features/auth/locale';
import { raceLocale } from '@/features/race/locale';
import { learnLocale } from '@/features/learn/locale';
import { adminLocale } from '@/features/admin/locale';
import { notificationsLocale } from '@/features/notifications/locale';
import { announcementsLocale } from '@/features/announcements/locale';
import { eventsLocale } from '@/features/events/locale';
import { warmupLocale } from '@/features/warmup/locale';
import { coursesLocale } from '@/features/courses/locale';
import { challengesLocale } from '@/features/challenges/locale';
import { seasonsLocale } from '@/features/seasons/locale';
import { progressLocale } from '@/features/progress/locale';
import { legendLocale } from '@/features/legend/locale';
import { admin26Locale } from '@/features/admin/locale-26';

export const resources = {
  en: { ...en, ...testLocale.en, ...pagesLocale.en, ...raceLocale.en, ...learnLocale.en, ...adminLocale.en, ...notificationsLocale.en, ...announcementsLocale.en, ...eventsLocale.en, ...warmupLocale.en, ...coursesLocale.en, ...challengesLocale.en, ...seasonsLocale.en, ...progressLocale.en, ...legendLocale.en, ...admin26Locale.en },
  de: { ...de, ...testLocale.de, ...pagesLocale.de, ...raceLocale.de, ...learnLocale.de, ...adminLocale.de, ...notificationsLocale.de, ...announcementsLocale.de, ...eventsLocale.de, ...warmupLocale.de, ...coursesLocale.de, ...challengesLocale.de, ...seasonsLocale.de, ...progressLocale.de, ...legendLocale.de, ...admin26Locale.de },
  es: { ...es, ...testLocale.es, ...pagesLocale.es, ...raceLocale.es, ...learnLocale.es, ...adminLocale.es, ...notificationsLocale.es, ...announcementsLocale.es, ...eventsLocale.es, ...warmupLocale.es, ...coursesLocale.es, ...challengesLocale.es, ...seasonsLocale.es, ...progressLocale.es, ...legendLocale.es, ...admin26Locale.es },
  pl: { ...pl, ...testLocale.pl, ...pagesLocale.pl, ...raceLocale.pl, ...learnLocale.pl, ...adminLocale.pl, ...notificationsLocale.pl, ...announcementsLocale.pl, ...eventsLocale.pl, ...warmupLocale.pl, ...coursesLocale.pl, ...challengesLocale.pl, ...seasonsLocale.pl, ...progressLocale.pl, ...legendLocale.pl, ...admin26Locale.pl },
};

void i18n.use(initReactI18next).init({
  resources,
  lng: useSettings.getState().uiLanguage,
  fallbackLng: 'en',
  supportedLngs: ['en', 'pl', 'de', 'es'],
  ns: Object.keys(resources.en),
  defaultNS: 'common',
  interpolation: { escapeValue: false },
  returnNull: false,
});

export default i18n;
