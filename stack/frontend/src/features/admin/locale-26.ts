// i18n namespaces for the 2.6 admin pages: system settings, seasons and challenges. Merged into i18next by
// src/i18n/index.ts. Each language has the same keys and placeholders (src/i18n/completeness.test.ts checks this).
export const admin26Locale = {
  en: {
    adminSettings: {
      title: 'System settings',
      intro: 'Every value here can be changed. Settings at their default have no stored value; reset returns a setting to its default.',
      reset: 'Reset to default',
      isDefault: 'Default',
      changed: 'Changed',
      range: 'Allowed: {{min}} to {{max}}',
    },
    adminSeasons: {
      title: 'Seasons',
      intro: 'Start and end seasons by hand, or let the in-app timer do it when automatic advance is on.',
      start: 'Start',
      end: 'End',
      delete: 'Delete',
      empty: 'No seasons yet.',
    },
    adminChallenges: {
      title: 'Challenges',
      intro: 'Every challenge with its creator, takes and expiry. Hidden challenges are visible here to moderators.',
      deleted: 'Deleted',
      takes: 'Takes',
      empty: 'No challenges yet.',
    },
  },
  pl: {
    adminSettings: {
      title: 'Ustawienia systemu',
      intro: 'Każdą wartość tutaj można zmienić. Ustawienia z wartością domyślną nie mają zapisanej wartości; reset przywraca domyślną.',
      reset: 'Przywróć domyślne',
      isDefault: 'Domyślne',
      changed: 'Zmienione',
      range: 'Dozwolone: od {{min}} do {{max}}',
    },
    adminSeasons: {
      title: 'Sezony',
      intro: 'Zaczynaj i kończ sezony ręcznie albo pozwól na to zegarowi w aplikacji, gdy automatyczne przejścia są włączone.',
      start: 'Start',
      end: 'Zakończ',
      delete: 'Usuń',
      empty: 'Brak sezonów.',
    },
    adminChallenges: {
      title: 'Wyzwania',
      intro: 'Wszystkie wyzwania z twórcą, podjęciami i terminem. Ukryte wyzwania widzą tu moderatorzy.',
      deleted: 'Usunięte',
      takes: 'Podjęcia',
      empty: 'Brak wyzwań.',
    },
  },
  de: {
    adminSettings: {
      title: 'Systemeinstellungen',
      intro: 'Jeder Wert hier ist änderbar. Einstellungen auf dem Standardwert haben keinen gespeicherten Wert; Zurücksetzen stellt den Standard wieder her.',
      reset: 'Auf Standard zurücksetzen',
      isDefault: 'Standard',
      changed: 'Geändert',
      range: 'Erlaubt: {{min}} bis {{max}}',
    },
    adminSeasons: {
      title: 'Saisons',
      intro: 'Starte und beende Saisons von Hand, oder lass es den Timer der App übernehmen, wenn die automatische Weiterschaltung an ist.',
      start: 'Starten',
      end: 'Beenden',
      delete: 'Löschen',
      empty: 'Noch keine Saisons.',
    },
    adminChallenges: {
      title: 'Herausforderungen',
      intro: 'Alle Herausforderungen mit Ersteller, Teilnahmen und Ablauf. Versteckte Herausforderungen sehen hier die Moderierenden.',
      deleted: 'Gelöscht',
      takes: 'Teilnahmen',
      empty: 'Noch keine Herausforderungen.',
    },
  },
  es: {
    adminSettings: {
      title: 'Ajustes del sistema',
      intro: 'Cada valor de aquí se puede cambiar. Los ajustes con su valor por defecto no tienen valor guardado; restablecer vuelve al valor por defecto.',
      reset: 'Restablecer',
      isDefault: 'Por defecto',
      changed: 'Cambiado',
      range: 'Permitido: de {{min}} a {{max}}',
    },
    adminSeasons: {
      title: 'Temporadas',
      intro: 'Inicia y termina temporadas a mano, o deja que lo haga el temporizador de la app cuando el avance automático esté activo.',
      start: 'Iniciar',
      end: 'Terminar',
      delete: 'Eliminar',
      empty: 'Aún no hay temporadas.',
    },
    adminChallenges: {
      title: 'Desafíos',
      intro: 'Todos los desafíos con su creador, participaciones y caducidad. Los moderadores ven aquí los desafíos ocultos.',
      deleted: 'Eliminado',
      takes: 'Participaciones',
      empty: 'Aún no hay desafíos.',
    },
  },
};
