/**
 * The system settings the admin panel can edit (2.6). Each setting is declared here, in code, with its type,
 * default and allowed range or values. The database stores only the values an admin has changed; a setting
 * at its default has no row. Settings never hold secrets, environment variables or database configuration.
 */

export interface BooleanSetting {
  key: string;
  label: string;
  type: 'boolean';
  default: boolean;
  description: string;
}

export interface IntegerSetting {
  key: string;
  label: string;
  type: 'integer';
  default: number;
  min: number;
  max: number;
  description: string;
}

export type SettingDefinition = BooleanSetting | IntegerSetting;

export const SETTINGS = [
  { key: 'registrationOpen', label: 'Registration open', type: 'boolean', default: true,
    description: 'When off, new accounts cannot register.' },
  { key: 'racesEnabled', label: 'Races enabled', type: 'boolean', default: true,
    description: 'When off, nobody can create a race room.' },
  { key: 'maxRacePlayers', label: 'Players per race', type: 'integer', default: 8, min: 2, max: 8,
    description: 'How many players one race room holds.' },
  { key: 'dailyEnabled', label: 'Daily challenge enabled', type: 'boolean', default: true,
    description: 'When off, the daily text and its leaderboard are hidden.' },
  { key: 'leaderboardDefaultVerifiedOnly', label: 'Leaderboards show verified results only', type: 'boolean', default: true,
    description: 'When on, leaderboards list verified results unless a visitor asks for unverified ones.' },
  { key: 'challengeMaxActivePerUser', label: 'Active challenges per user', type: 'integer', default: 20, min: 1, max: 100,
    description: 'How many challenges one user may have open at a time.' },
  { key: 'challengeDefaultExpiryDays', label: 'Default challenge length (days)', type: 'integer', default: 7, min: 1, max: 30,
    description: 'How long a new challenge stays open unless the creator picks otherwise.' },
  { key: 'seasonsAutoAdvance', label: 'Seasons start and end automatically', type: 'boolean', default: true,
    description: 'When on, the server starts and ends seasons on their scheduled times.' },
  { key: 'announcementsMaxActive', label: 'Announcements shown at once', type: 'integer', default: 3, min: 1, max: 10,
    description: 'How many active announcements the site shows at the same time.' },
  { key: 'progressReportsEnabled', label: 'Monthly progress reports', type: 'boolean', default: true,
    description: 'When off, the progress report page is unavailable.' },
] as const satisfies readonly SettingDefinition[];

export type SettingKey = (typeof SETTINGS)[number]['key'];

export function definitionFor(key: string): SettingDefinition | undefined {
  return (SETTINGS as readonly SettingDefinition[]).find((s) => s.key === key);
}
