// Mirrors the backend types (docs/SPEC.md and docs/SPEC-2.1.md). Kept local to the API layer,
// so the wire format does not depend on the engine's in-progress unions.
export type Language = 'en' | 'pl' | 'de' | 'es';
export type Mode = 'time' | 'words' | 'quote' | 'zen' | 'pangram' | 'custom' | 'daily' | 'weak' | 'code';
export type QuoteLength = 'short' | 'medium' | 'long' | 'any';


export type PublicUser = {
  id: number;
  name: string;
  email: string;
  /** Sorted. Empty for ordinary users. Any permission grants admin.access. */
  permissions: string[];
  createdAt: string;
  /** True once the user has followed the link in the verification email. */
  emailVerified: boolean;
  /** True when two-factor sign-in is switched on. */
  twoFactorEnabled: boolean;
};

/** POST /auth/login: a session with the user, or a ticket for the second step when two-factor is on. */
export type LoginResponse = { user: PublicUser } | { twoFactorRequired: true; ticket: string };

export type RecoveryCodesResponse = { recoveryCodes: string[] };

export type TwoFactorSetupResponse = { secret: string; otpauthUrl: string };

export type ResultInput = {
  /** 'event' is a typing event result: mode2 is the event slug and a replay is required (docs/SPEC-2.5.md). */
  mode: Mode | 'event';
  mode2: string; // max 16 chars
  language: Language;
  wpm: number; // 0..350
  rawWpm: number; // 0..400
  accuracy: number; // 0..100
  consistency: number; // 0..100
  durationMs: number; // int, 1000..3_600_000
  charStats: { correct: number; incorrect: number; extra: number; missed: number };
  punctuation: boolean;
  numbers: boolean;
  /** The keystroke replay. Required for event results; the server verifies it. */
  replay?: Replay;
  /** The final test of a warm-up (2.6): the day is recorded only when this result is verified. */
  warmup?: boolean;
  /** The challenge this run takes (2.6). 10 characters. */
  challengeId?: string;
};

/** The keystroke replay a result is verified with (src/results/results.schemas.ts). */
export type ReplayEvent = { t: number; k: 'c' | 's' | 'b' | 'B' | 'n'; ch?: string };
export type Replay = { v: 1; words: string[]; events: ReplayEvent[]; code?: { breaks: boolean[]; indent: number[] } };
/** A verified result's summary and replay (GET /api/results/:id/replay). */
export type ReplayDto = {
  result: {
    id: number;
    name: string;
    mode: string;
    mode2: string;
    language: string;
    wpm: number;
    rawWpm: number;
    accuracy: number;
    consistency: number;
    durationMs: number;
    createdAt: string;
  };
  replay: Replay;
};

export interface Quote {
  id: number;
  language: Language;
  text: string;
  source: string;
  length: number;
}

export interface Result {
  id: number;
  /** Whether the replay was checked. Results saved without one are unverified. */
  verified?: boolean;
  mode: string;
  mode2: string;
  language: string;
  wpm: number;
  rawWpm: number;
  accuracy: number;
  consistency: number;
  durationMs: number;
  charStats: { correct: number; incorrect: number; extra: number; missed: number };
  punctuation: boolean;
  numbers: boolean;
  createdAt: string;
}

export type BestEntry = {
  mode: string;
  mode2: string;
  language: string;
  wpm: number;
  accuracy: number;
  createdAt: string;
};

export type Summary = {
  totalTests: number;
  totalTimeMs: number;
  averageWpm: number;
  averageAccuracy: number; // over the last 10
  bests: BestEntry[]; // best per (mode, mode2, language)
};

export type LeaderboardEntry = {
  rank: number;
  name: string;
  wpm: number;
  rawWpm: number;
  accuracy: number;
  createdAt: string;
  /** Whether the entry's replay was checked (event boards are verified only). */
  verified?: boolean;
  resultId?: number;
};

export type RecentResult = {
  mode: string;
  mode2: string;
  language: string;
  wpm: number;
  accuracy: number;
  createdAt: string;
};

export type PublicProfile = {
  name: string;
  createdAt: string;
  totalTests: number;
  totalTimeMs: number;
  bests: BestEntry[]; // ranked modes only, best per (mode, mode2, language)
  recent: RecentResult[]; // last 10
  streak: Streak;
  achievements: Achievement[]; // in unlock order
  activity: ActivityDay[]; // last 365 UTC days, only days with tests
  followers: number;
  following: number;
  /** False for anonymous viewers and for your own profile. */
  isFollowing: boolean;
  /** Season records, newest first (Task 11). */
  seasons: ProfileSeason[];
};

// Insights, achievements and export (docs/SPEC-2.2.md). Mirrors stack/backend/src/results/insights.ts.
export type Streak = { current: number; longest: number };
export type ActivityDay = { date: string; tests: number }; // YYYY-MM-DD (UTC)
export type HistogramBucket = { from: number; count: number }; // wpm buckets of 10
export type HourBucket = { hour: number; tests: number; avgWpm: number }; // 0-23 UTC

export type AchievementId =
  | 'first_test'
  | 'tests_100'
  | 'tests_1000'
  | 'wpm_60'
  | 'wpm_80'
  | 'wpm_100'
  | 'wpm_120'
  | 'wpm_150'
  | 'perfect'
  | 'marathon'
  | 'polyglot'
  | 'pangram_hunter'
  | 'daily_first'
  | 'streak_3'
  | 'streak_7'
  | 'streak_30';

export type Achievement = { id: AchievementId; unlockedAt: string };

export type Insights = {
  streak: Streak;
  activity: ActivityDay[];
  histogram: HistogramBucket[];
  byHour: HourBucket[];
  achievements: Achievement[];
};

export type ExportFormat = 'csv' | 'json';

export type LeaderboardScope = 'all' | 'following';
export type LeaderboardQuery = {
  mode: string;
  mode2: string;
  language: Language;
  scope?: LeaderboardScope;
  /** Unverified results are listed too. Off by default: a board shows only results whose replay was checked. */
  includeUnverified?: boolean;
};

// Friends and moderation (docs/SPEC-2.3.md).
export type ReportReason = 'name' | 'cheating' | 'other';
export type ReportInput = { reason: ReportReason; details?: string };
export type ReportStatus = 'open' | 'resolved' | 'dismissed';
export type FollowState = { following: boolean };

// Admin panel (docs/SPEC-2.4.md, all under /api/admin). Lists are paginated: { items, total, page, pageSize }.
export type Paged<T> = { items: T[]; total: number; page: number; pageSize: number };
export type SortOrder = 'asc' | 'desc';

export type AdminStats = {
  users: { total: number; new7d: number; banned: number };
  results: { total: number; today: number; last7d: number };
  reports: { open: number };
  races: { rooms: number; players: number };
  signupsByDay: DayCount[];
  resultsByDay: DayCount[];
};
export type DayCount = { date: string; count: number };

export type AdminGroup = {
  id: number;
  name: string;
  description: string;
  system: boolean;
  permissions: string[];
  memberCount: number;
  updatedAt: string;
};
export type GroupMember = { id: number; name: string; bannedAt: string | null };
export type AdminGroupDetail = AdminGroup & { members: GroupMember[] };

export type GroupRef = { id: number; name: string };
export type AdminUserRow = {
  id: number;
  name: string;
  email: string;
  createdAt: string;
  bannedAt: string | null;
  groups: GroupRef[];
  resultCount: number;
};
export type AdminResultRow = {
  id: number;
  mode: string;
  mode2: string;
  language: string;
  wpm: number;
  rawWpm: number;
  accuracy: number;
  consistency: number;
  durationMs: number;
  createdAt: string;
};
export type AdminUserReportRef = {
  id: number;
  reason: ReportReason;
  status: ReportStatus;
  details: string | null;
  createdAt: string;
  reporter: { id: number; name: string };
  target: { id: number; name: string };
};
export type AdminUserDetail = AdminUserRow & {
  banReason: string | null;
  emailVerified: boolean;
  twoFactorEnabled: boolean;
  effectivePermissions: string[];
  /** What the user's groups grant, ignoring a suspension: decides who may manage them. */
  heldPermissions: string[];
  stats: { tests: number; bestWpm: number | null; lastResultAt: string | null };
  recentResults: AdminResultRow[];
  reportsReceived: AdminUserReportRef[];
  reportsMade: AdminUserReportRef[];
};

export type AdminResult = AdminResultRow & { user: { id: number; name: string } };

export type AdminReport = {
  id: number;
  reason: ReportReason;
  details: string | null;
  status: ReportStatus;
  createdAt: string;
  resolvedAt: string | null;
  reporter: { id: number; name: string };
  target: { id: number; name: string; bannedAt: string | null; banReason: string | null };
  targetResults: AdminResultRow[];
};

export type AdminQuote = Quote;

export type AdminRacePlayer = { name: string; isGuest: boolean; connected: boolean; progress: number };
export type AdminRace = {
  id: string;
  language: Language;
  status: string;
  players: AdminRacePlayer[];
  createdAt: string;
  lastActivity: string;
};

export type AdminAuditEntry = {
  id: number;
  adminId: number | null;
  /** Null for CLI actions and for admins deleted since. */
  adminName: string | null;
  action: string;
  target: string;
  note: string | null;
  createdAt: string;
};

// Social UI (docs/SPEC-2.5.md): notifications, announcements, events and their admin pages.
export type NotificationKind = 'follow' | 'report_outcome' | 'pb_beaten' | 'announcement' | 'event_start';
export type AppNotification = {
  id: number;
  kind: NotificationKind | string;
  /** follow {by}, report_outcome {target}, pb_beaten {by, mode, mode2, language, wpm}. */
  data: Record<string, string | number>;
  readAt: string | null;
  createdAt: string;
};
export type UnreadCount = { count: number };
export type MarkReadResult = { updated: number };

export type AnnouncementLevel = 'info' | 'warning';
export type Announcement = {
  id: number;
  message: string;
  level: AnnouncementLevel | string;
  startsAt: string;
  endsAt: string | null;
  createdAt: string;
};

export type EventState = 'upcoming' | 'active' | 'past';
export type EventSummary = {
  slug: string;
  title: string;
  description: string;
  language: Language;
  startsAt: string;
  endsAt: string;
  state: EventState;
};
/** `text` is null until the event starts. */
export type EventDetail = EventSummary & { text: string | null };
export type EventListing = { upcoming: EventSummary[]; active: EventSummary[]; past: EventSummary[] };

/** The admin view of an event (the text is always included). */
export type AdminEvent = EventSummary & { id: number; text: string; createdAt: string };
export type AdminAnnouncement = Announcement;

// 2.6: warm-up, challenges, seasons, progress reports, system settings. Mirror the backend responses (stack/backend/src).

/** The warm-up streak (UTC days). `today` is true when a verified warm-up was saved today. */
export type WarmupStreak = Streak & { today: boolean };

export type ChallengeMode = 'time' | 'words' | 'quote' | 'daily' | 'code';
export type CodeLanguage = 'js' | 'py' | 'rs' | 'go';

/** What a creator sends. There is no text field: the server builds the text (2.6). */
export interface ChallengeCreateInput {
  mode: ChallengeMode;
  mode2?: string;
  language: Language;
  codeLanguage?: CodeLanguage;
  scoreToBeat?: number;
  expiresInDays?: number;
}

export interface ChallengeCreated {
  id: number;
  slug: string;
  expiresAt: string;
}

/** The text a challenge carries. Built by the server once, at creation. */
export interface ChallengeText {
  words: string[];
  breaks?: boolean[];
  indent?: number[];
  source?: string;
  mode2: string;
}

export interface ChallengeView {
  slug: string;
  mode: string;
  mode2: string;
  language: string;
  text: ChallengeText;
  creator: string;
  scoreToBeat: number | null;
  createdAt: string;
  expiresAt: string;
  takeable: boolean;
}

export interface ChallengeTaker {
  name: string;
  wpm: number;
  accuracy: number;
  createdAt: string;
}

export interface AdminChallenge {
  id: number;
  slug: string;
  creator: string | null;
  mode: string;
  mode2: string;
  language: string;
  createdAt: string;
  expiresAt: string;
  deletedAt: string | null;
  takes: number;
}

export type SeasonStatus = 'scheduled' | 'active' | 'ended';
export type SeasonTier = 'master' | 'diamond' | 'gold' | 'silver' | 'bronze';

export interface Season {
  id: number;
  slug: string;
  name: string;
  mode: string;
  mode2: string;
  language: string;
  startsAt: string;
  endsAt: string | null;
  status: SeasonStatus;
}

export interface SeasonListing {
  current: Season | null;
  upcoming: Season[];
  past: Season[];
}

export interface SeasonBoardEntry {
  rank: number;
  name: string;
  wpm: number;
  tier: SeasonTier;
}

export interface SeasonBoard {
  season: Season;
  entries: SeasonBoardEntry[];
}

/** The fields an admin sends to create a season. The slug is made by the server. */
export interface SeasonInput {
  name: string;
  mode: 'time' | 'words' | 'quote' | 'pangram';
  mode2: string;
  language: Language;
  startsAt: string;
  endsAt?: string | null;
}

export interface ProgressWeek {
  week: string;
  medianWpm: number;
}

export interface ProgressPersonalBest {
  mode: string;
  mode2: string;
  language: string;
  wpm: number;
  createdAt: string;
}

/** Mirrors stack/backend/src/reports/progress.ts (ProgressReport). */
export interface ProgressReport {
  month: string;
  tests: number;
  totalTimeMs: number;
  weeklyMedianWpm: ProgressWeek[];
  wpmChange: number | null;
  averageAccuracy: number | null;
  averageConsistency: number | null;
  personalBests: ProgressPersonalBest[];
  modes: Record<string, number>;
  languages: Record<string, number>;
}

export type SettingType = 'boolean' | 'integer';

export interface SystemSetting {
  key: string;
  label: string;
  type: SettingType;
  description: string;
  default: boolean | number;
  value: boolean | number;
  isDefault: boolean;
  min?: number;
  max?: number;
}

/** A season record on a public profile (Task 11). */
export interface ProfileSeason {
  slug: string;
  name: string;
  tier: SeasonTier;
  rank: number;
  wpm: number;
  endsAt: string | null;
}
