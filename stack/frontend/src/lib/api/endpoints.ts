import type { Language, QuoteLength } from '@/lib/engine/types';
import { api, apiBlob } from './client';
import type {
  AdminAnnouncement,
  AdminEvent,
  AdminAuditEntry,
  AdminGroup,
  AdminGroupDetail,
  AdminQuote,
  AdminRace,
  AdminReport,
  AdminResult,
  AdminStats,
  AdminUserDetail,
  AdminUserRow,
  GroupMember,
  Paged,
  ExportFormat,
  FollowState,
  ReportInput,
  Insights,
  LeaderboardEntry,
  LeaderboardQuery,
  PublicProfile,
  LoginResponse,
  PublicUser,
  Quote,
  RecoveryCodesResponse,
  ReplayDto,
  Result,
  ResultInput,
  SortOrder,
  Summary,
  ReportStatus,
  AppNotification,
  Announcement,
  EventDetail,
  EventListing,
  MarkReadResult,
  UnreadCount,
  TwoFactorSetupResponse,
  AdminChallenge, ChallengeCreateInput, ChallengeCreated, ChallengeTaker, ChallengeView, ProgressReport, Season, SeasonBoard, SeasonInput, SeasonListing, SystemSetting, WarmupStreak,
} from './types';

export const authApi = {
  register: (input: { name: string; email: string; password: string }) =>
    api<{ user: PublicUser }>('/auth/register', { method: 'POST', body: input }),
  /** { user } with a session cookie, or { twoFactorRequired, ticket } for the second step. */
  login: (input: { email: string; password: string }) =>
    api<LoginResponse>('/auth/login', { method: 'POST', body: input }),
  logout: () => api<{ ok: true }>('/auth/logout', { method: 'POST' }),
  me: (signal?: AbortSignal) => api<{ user: PublicUser }>('/auth/me', { signal }),
  changePassword: (input: { currentPassword: string; newPassword: string }) =>
    api<{ ok: true }>('/auth/password', { method: 'PATCH', body: input }),
  deleteAccount: (input: { password: string }) =>
    api<{ ok: true }>('/auth/account', { method: 'DELETE', body: input }),

  // Password reset and email verification (the links in the emails).
  /** Always { ok: true }, whether or not the email has an account. */
  forgotPassword: (input: { email: string }) =>
    api<{ ok: true }>('/auth/password/forgot', { method: 'POST', body: input }),
  resetPassword: (input: { token: string; newPassword: string }) =>
    api<{ ok: true }>('/auth/password/reset', { method: 'POST', body: input }),
  verifyEmail: (input: { token: string }) =>
    api<{ ok: true }>('/auth/email/verify', { method: 'POST', body: input }),
  resendVerification: () => api<{ ok: true }>('/auth/email/resend', { method: 'POST' }),

  // Two-factor sign-in
  /** The second login step: the ticket from login, and a 6-digit code or a recovery code. */
  verifyTwoFactor: (input: { ticket: string; code: string }) =>
    api<{ user: PublicUser }>('/auth/2fa/verify', { method: 'POST', body: input }),
  setupTwoFactor: () => api<TwoFactorSetupResponse>('/auth/2fa/setup', { method: 'POST' }),
  enableTwoFactor: (input: { code: string }) =>
    api<RecoveryCodesResponse>('/auth/2fa/enable', { method: 'POST', body: input }),
  disableTwoFactor: (input: { password: string; code: string }) =>
    api<{ ok: true }>('/auth/2fa/disable', { method: 'POST', body: input }),
  regenerateRecoveryCodes: (input: { password: string; code: string }) =>
    api<RecoveryCodesResponse>('/auth/2fa/recovery-codes', { method: 'POST', body: input }),
};

export const quotesApi = {
  random: (params: { language: Language; length: QuoteLength }, signal?: AbortSignal) =>
    api<Quote>(`/quotes/random?${new URLSearchParams(params).toString()}`, { signal }),
};

export const resultsApi = {
  submit: (input: ResultInput) => api<Result>('/results', { method: 'POST', body: input }),
  mine: (limit = 50, signal?: AbortSignal) =>
    api<Result[]>(`/results/me?limit=${limit}`, { signal }),
  summary: (signal?: AbortSignal) => api<Summary>('/results/me/summary', { signal }),
  /** A verified result's summary and replay. 404 for unverified, unknown or banned-user results. */
  replay: (id: number, signal?: AbortSignal) => api<ReplayDto>(`/results/${id}/replay`, { signal }),
  insights: (signal?: AbortSignal) => api<Insights>('/results/me/insights', { signal }),
  /** Throttled to 5 a minute by the server: a 429 ApiError means too many downloads. */
  export: (format: ExportFormat, signal?: AbortSignal) =>
    apiBlob(`/results/me/export?format=${format}`, { signal }),
};

export const leaderboardApi = {
  get: (query: LeaderboardQuery, signal?: AbortSignal) => {
    // `scope` is only sent when it is set, so the default request is unchanged.
    const params: Record<string, string> = { mode: query.mode, mode2: query.mode2, language: query.language };
    if (query.scope) params.scope = query.scope;
    // The server lists only verified results unless verified=false is sent.
    if (query.includeUnverified) params.verified = 'false';
    return api<LeaderboardEntry[]>(`/leaderboard?${new URLSearchParams(params).toString()}`, { signal });
  },
};

// Notifications, announcements and events (docs/SPEC-2.5.md). The notification routes need a session.
export const notificationsApi = {
  list: (params: { page?: number; pageSize?: number; unread?: boolean }, signal?: AbortSignal) =>
    api<Paged<AppNotification>>(`/notifications${query({ page: params.page, pageSize: params.pageSize, unread: params.unread ? 'true' : undefined })}`, { signal }),
  unreadCount: (signal?: AbortSignal) => api<UnreadCount>('/notifications/unread-count', { signal }),
  /** Without ids, every unread notification of the signed-in user is marked read. */
  markRead: (ids?: number[]) =>
    api<MarkReadResult>('/notifications/read', { method: 'POST', body: ids ? { ids } : {} }),
};

export const announcementsApi = {
  active: (signal?: AbortSignal) => api<Announcement[]>('/announcements/active', { signal }),
};

export const eventsApi = {
  list: (signal?: AbortSignal) => api<EventListing>('/events', { signal }),
  detail: (slug: string, signal?: AbortSignal) => api<EventDetail>(`/events/${encodeURIComponent(slug)}`, { signal }),
  leaderboard: (slug: string, signal?: AbortSignal) =>
    api<LeaderboardEntry[]>(`/events/${encodeURIComponent(slug)}/leaderboard`, { signal }),
};

const userPath = (name: string) => `/users/${encodeURIComponent(name)}`;

export const usersApi = {
  profile: (name: string, signal?: AbortSignal) => api<PublicProfile>(userPath(name), { signal }),
  follow: (name: string) => api<FollowState>(`${userPath(name)}/follow`, { method: 'PUT' }),
  unfollow: (name: string) => api<FollowState>(`${userPath(name)}/follow`, { method: 'DELETE' }),
  report: (name: string, input: ReportInput) =>
    api<{ ok: true }>(`${userPath(name)}/report`, { method: 'POST', body: input }),
};

type Query = Record<string, string | number | boolean | undefined | null>;

/** A query string with the empty values left out. */
function query(params: Query): string {
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '' || value === false) continue;
    qs.set(key, String(value));
  }
  const text = qs.toString();
  return text ? `?${text}` : '';
}

const adminPath = (rest: string) => `/admin${rest}`;
const json = (body: unknown) => ({ body });

export interface PageParams {
  page?: number;
  pageSize?: number;
}

export interface UserListParams extends PageParams {
  q?: string;
  /** Sent as the string 'true' or 'false' (a boolean false would be dropped by the query builder). */
  banned?: 'true' | 'false';
  group?: number;
  sort?: 'created' | 'name' | 'results';
  order?: SortOrder;
}

export interface ResultListParams extends PageParams {
  user?: string;
  mode?: string;
  language?: string;
  suspicious?: boolean;
  sort?: 'created' | 'wpm';
  order?: SortOrder;
}

export interface QuoteListParams extends PageParams {
  language?: string;
  q?: string;
}

export interface AuditListParams extends PageParams {
  action?: string;
  admin?: string;
  target?: string;
}

export interface AnnouncementInput {
  message: string;
  level: 'info' | 'warning';
  startsAt: string;
  /** null for no end. */
  endsAt: string | null;
}

export interface EventCreateInput {
  slug: string;
  title: string;
  description: string;
  language: string;
  text: string;
  startsAt: string;
  endsAt: string;
}

export type EventUpdateInput = Partial<Omit<EventCreateInput, 'slug'>>;

export interface QuoteInput {
  language: string;
  text: string;
  source: string;
}

export const adminApi = {
  stats: (signal?: AbortSignal) => api<AdminStats>(adminPath('/stats'), { signal }),

  // Groups and permissions
  /** One page of groups (the groups list). */
  groups: (params: PageParams, signal?: AbortSignal) =>
    api<Paged<AdminGroup>>(adminPath(`/groups${query({ ...params })}`), { signal }),
  /** Every group, for the matrix, the user filter and the user's group list (the server caps a page at 100). */
  allGroups: async (signal?: AbortSignal): Promise<AdminGroup[]> =>
    (await api<Paged<AdminGroup>>(adminPath('/groups?pageSize=100'), { signal })).items,
  group: (id: number, signal?: AbortSignal) => api<AdminGroupDetail>(adminPath(`/groups/${id}`), { signal }),
  createGroup: (input: { name: string; description?: string; permissions?: string[] }) =>
    api<AdminGroup>(adminPath('/groups'), { method: 'POST', ...json(input) }),
  updateGroup: (id: number, input: { name?: string; description?: string }) =>
    api<AdminGroup>(adminPath(`/groups/${id}`), { method: 'PATCH', ...json(input) }),
  /** Replaces the group's permissions. The response says which implied read keys the server added. */
  setGroupPermissions: (id: number, permissions: string[]) =>
    api<AdminGroup & { impliedAdded: string[] }>(adminPath(`/groups/${id}/permissions`), {
      method: 'PUT',
      ...json({ permissions }),
    }),
  deleteGroup: (id: number) => api<{ ok: true }>(adminPath(`/groups/${id}`), { method: 'DELETE' }),
  addMember: (groupId: number, userId: number) =>
    api<GroupMember>(adminPath(`/groups/${groupId}/members/${userId}`), { method: 'PUT' }),
  removeMember: (groupId: number, userId: number) =>
    api<{ ok: true }>(adminPath(`/groups/${groupId}/members/${userId}`), { method: 'DELETE' }),

  // Users
  users: (params: UserListParams, signal?: AbortSignal) =>
    api<Paged<AdminUserRow>>(adminPath(`/users${query({ ...params })}`), { signal }),
  user: (id: number, signal?: AbortSignal) => api<AdminUserDetail>(adminPath(`/users/${id}`), { signal }),
  renameUser: (id: number, name: string) =>
    api<AdminUserRow>(adminPath(`/users/${id}`), { method: 'PATCH', ...json({ name }) }),
  /** Changes the account's email or verified flag (users.edit). Send only the fields that change. */
  updateUser: (id: number, input: { email?: string; emailVerified?: boolean }) =>
    api<AdminUserRow>(adminPath(`/users/${id}`), { method: 'PATCH', ...json(input) }),
  /** Emails the user a password reset link (users.edit). */
  sendReset: (id: number) => api<{ ok: true }>(adminPath(`/users/${id}/send-reset`), { method: 'POST' }),
  revokeSessions: (id: number) => api<{ ok: true }>(adminPath(`/users/${id}/revoke-sessions`), { method: 'POST' }),
  /** Turns off the user's two-factor sign-in (users.security). Their sessions end. */
  reset2fa: (id: number) => api<{ ok: true }>(adminPath(`/users/${id}/2fa/reset`), { method: 'POST' }),
  ban: (id: number, reason: string) =>
    api<AdminUserRow>(adminPath(`/users/${id}/ban`), { method: 'POST', ...json({ reason }) }),
  unban: (id: number) => api<AdminUserRow>(adminPath(`/users/${id}/unban`), { method: 'POST' }),
  setUserGroups: (id: number, groupIds: number[]) =>
    api<AdminUserRow>(adminPath(`/users/${id}/groups`), { method: 'PUT', ...json({ groupIds }) }),
  deleteUser: (id: number, confirm: string) =>
    api<{ ok: true }>(adminPath(`/users/${id}`), { method: 'DELETE', ...json({ confirm }) }),

  // Results
  results: (params: ResultListParams, signal?: AbortSignal) =>
    api<Paged<AdminResult>>(adminPath(`/results${query({ ...params })}`), { signal }),
  deleteResult: (id: number) => api<{ ok: true }>(adminPath(`/results/${id}`), { method: 'DELETE' }),

  // Reports
  reports: (params: PageParams & { status: ReportStatus }, signal?: AbortSignal) =>
    api<Paged<AdminReport>>(adminPath(`/reports${query({ ...params })}`), { signal }),
  resolveReport: (id: number) => api<{ id: number; status: ReportStatus }>(adminPath(`/reports/${id}/resolve`), { method: 'POST' }),
  dismissReport: (id: number) => api<{ id: number; status: ReportStatus }>(adminPath(`/reports/${id}/dismiss`), { method: 'POST' }),

  // Quotes
  quotes: (params: QuoteListParams, signal?: AbortSignal) =>
    api<Paged<AdminQuote>>(adminPath(`/quotes${query({ ...params })}`), { signal }),
  createQuote: (input: QuoteInput) => api<AdminQuote>(adminPath('/quotes'), { method: 'POST', ...json(input) }),
  updateQuote: (id: number, input: Partial<QuoteInput>) =>
    api<AdminQuote>(adminPath(`/quotes/${id}`), { method: 'PATCH', ...json(input) }),
  deleteQuote: (id: number) => api<{ ok: true }>(adminPath(`/quotes/${id}`), { method: 'DELETE' }),

  // Races
  races: (signal?: AbortSignal) => api<AdminRace[]>(adminPath('/races'), { signal }),
  closeRace: (id: string) => api<{ ok: true }>(adminPath(`/races/${encodeURIComponent(id)}`), { method: 'DELETE' }),

  // Announcements (announcements.manage)
  announcements: (params: PageParams, signal?: AbortSignal) =>
    api<Paged<AdminAnnouncement>>(adminPath(`/announcements${query({ ...params })}`), { signal }),
  createAnnouncement: (input: AnnouncementInput) =>
    api<AdminAnnouncement>(adminPath('/announcements'), { method: 'POST', ...json(input) }),
  updateAnnouncement: (id: number, input: Partial<AnnouncementInput>) =>
    api<AdminAnnouncement>(adminPath(`/announcements/${id}`), { method: 'PATCH', ...json(input) }),
  deleteAnnouncement: (id: number) => api<{ ok: true }>(adminPath(`/announcements/${id}`), { method: 'DELETE' }),

  // Events (events.manage)
  events: (params: PageParams, signal?: AbortSignal) =>
    api<Paged<AdminEvent>>(adminPath(`/events${query({ ...params })}`), { signal }),
  createEvent: (input: EventCreateInput) => api<AdminEvent>(adminPath('/events'), { method: 'POST', ...json(input) }),
  /** The slug is fixed once created, so it is not sent. Text and language are refused once the event has started. */
  updateEvent: (id: number, input: EventUpdateInput) =>
    api<AdminEvent>(adminPath(`/events/${id}`), { method: 'PATCH', ...json(input) }),
  deleteEvent: (id: number) => api<{ ok: true }>(adminPath(`/events/${id}`), { method: 'DELETE' }),

  // Audit log
  actions: (params: AuditListParams, signal?: AbortSignal) =>
    api<Paged<AdminAuditEntry>>(adminPath(`/actions${query({ ...params })}`), { signal }),
};

// 2.6 clients. Paths mirror the backend controllers (warmup, challenges, seasons, reports, admin).

export const warmupApi = {
  /** The signed-in user's warm-up streak (UTC days). */
  streak: (signal?: AbortSignal) => api<WarmupStreak>('/warmup/streak', { signal }),
};

export const challengesApi = {
  create: (input: ChallengeCreateInput) => api<ChallengeCreated>('/challenges', { method: 'POST', ...json(input) }),
  get: (slug: string, signal?: AbortSignal) =>
    api<ChallengeView>(`/challenges/${encodeURIComponent(slug)}`, { signal }),
  takers: (slug: string, signal?: AbortSignal) =>
    api<ChallengeTaker[]>(`/challenges/${encodeURIComponent(slug)}/takers`, { signal }),
  remove: (id: number) => api<{ ok: true }>(`/challenges/${id}`, { method: 'DELETE' }),
};

export const seasonsApi = {
  /** The current, upcoming and past seasons. */
  list: (signal?: AbortSignal) => api<SeasonListing>('/seasons', { signal }),
  leaderboard: (slug: string, signal?: AbortSignal) =>
    api<SeasonBoard>(`/seasons/${encodeURIComponent(slug)}/leaderboard`, { signal }),
};

export const progressApi = {
  /** The signed-in user's report for one month, YYYY-MM (UTC). */
  month: (month: string, signal?: AbortSignal) =>
    api<ProgressReport>(`/reports/progress?month=${encodeURIComponent(month)}`, { signal }),
};

export const settingsApi = {
  /** Every system setting, with its default and current value (admin). */
  list: (signal?: AbortSignal) => api<SystemSetting[]>('/admin/settings', { signal }),
  update: (key: string, value: boolean | number) =>
    api<SystemSetting>(`/admin/settings/${encodeURIComponent(key)}`, { method: 'PATCH', ...json({ value }) }),
  reset: (key: string) => api<SystemSetting>(`/admin/settings/${encodeURIComponent(key)}/reset`, { method: 'POST' }),
};

export const adminSeasonsApi = {
  list: (params: PageParams, signal?: AbortSignal) =>
    api<Paged<Season>>(adminPath(`/seasons${query({ ...params })}`), { signal }),
  create: (input: SeasonInput) => api<Season>(adminPath('/seasons'), { method: 'POST', ...json(input) }),
  update: (id: number, input: Partial<SeasonInput>) =>
    api<Season>(adminPath(`/seasons/${id}`), { method: 'PATCH', ...json(input) }),
  start: (id: number) => api<Season>(adminPath(`/seasons/${id}/start`), { method: 'POST' }),
  end: (id: number) => api<Season>(adminPath(`/seasons/${id}/end`), { method: 'POST' }),
  remove: (id: number) => api<{ ok: true }>(adminPath(`/seasons/${id}`), { method: 'DELETE' }),
};

export const adminChallengesApi = {
  list: (params: PageParams & { q?: string }, signal?: AbortSignal) =>
    api<Paged<AdminChallenge>>(adminPath(`/challenges${query({ ...params })}`), { signal }),
};
