import { ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { Prisma, Season } from '@prisma/client';
import type { AuthUser } from '../auth/jwt-auth.guard';
import { pageArgs, toPage, type Page, type PageQuery } from '../common/pagination';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { type BoardRow, rankBoard, type RankedRow } from './board';
import type { Tier } from './season-tiers';

export interface SeasonInput {
  name: string;
  mode: string;
  mode2: string;
  language: string;
  startsAt: Date;
  endsAt: Date | null;
}

export interface SeasonDto {
  id: number;
  slug: string;
  name: string;
  mode: string;
  mode2: string;
  language: string;
  startsAt: string;
  endsAt: string | null;
  status: string;
}

export interface SeasonBoardEntry {
  rank: number;
  name: string;
  wpm: number;
  tier: Tier;
}

type Db = Prisma.TransactionClient | PrismaService;

export function toSeasonDto(s: Season): SeasonDto {
  return {
    id: s.id,
    slug: s.slug,
    name: s.name,
    mode: s.mode,
    mode2: s.mode2,
    language: s.language,
    startsAt: s.startsAt.toISOString(),
    endsAt: s.endsAt?.toISOString() ?? null,
    status: s.status,
  };
}

/**
 * Seasons (2.6): time-boxed boards. At most one season is active at a time. Every transition is a conditional
 * write on the status it expects, so running one twice changes nothing the second time. Ending a season writes
 * its standings in the same transaction, and only the call that actually ends it writes them.
 */
@Injectable()
export class SeasonsService {
  private readonly logger = new Logger(SeasonsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
  ) {}

  /** The board of a season: each user's best verified result in the window, among the season's board filters. */
  async boardRows(season: Pick<Season, 'mode' | 'mode2' | 'language' | 'startsAt' | 'endsAt'>, until: Date, db: Db = this.prisma): Promise<BoardRow[]> {
    const rows = await db.result.findMany({
      where: {
        mode: season.mode,
        mode2: season.mode2,
        language: season.language,
        verified: true,
        createdAt: { gte: season.startsAt, lte: season.endsAt ?? until },
        user: { bannedAt: null, emailVerifiedAt: { not: null } },
      },
      select: { id: true, userId: true, wpm: true, createdAt: true, user: { select: { name: true } } },
    });
    return rows.map((r) => ({ userId: r.userId, name: r.user.name, wpm: r.wpm, createdAt: r.createdAt, resultId: r.id }));
  }

  async create(input: SeasonInput, admin: AuthUser): Promise<SeasonDto> {
    if (input.endsAt && input.endsAt <= input.startsAt) throw new ConflictException('A season must end after it starts');
    return this.prisma.writeTx(async (tx) => {
      const row = await tx.season.create({
        data: { ...input, slug: await this.freshSlug(tx), createdBy: admin.id },
      });
      await tx.adminAction.create({
        data: { adminId: admin.id, action: 'season_create', target: `season:${row.id}`, note: JSON.stringify({ name: row.name }) },
      });
      return toSeasonDto(row);
    });
  }

  /** Only a scheduled season can be edited: the window and board are fixed once it has started. */
  async update(id: number, input: Partial<SeasonInput>, admin: AuthUser): Promise<SeasonDto> {
    return this.prisma.writeTx(async (tx) => {
      const current = await this.require(tx, id);
      if (current.status !== 'scheduled') throw new ConflictException('Only a scheduled season can be edited');
      const startsAt = input.startsAt ?? current.startsAt;
      const endsAt = input.endsAt !== undefined ? input.endsAt : current.endsAt;
      if (endsAt && endsAt <= startsAt) throw new ConflictException('A season must end after it starts');
      const res = await tx.season.updateMany({ where: { id, status: 'scheduled' }, data: { ...input, startsAt, endsAt } });
      if (res.count !== 1) throw new ConflictException('This season has already changed. Reload and try again.');
      await tx.adminAction.create({
        data: { adminId: admin.id, action: 'season_update', target: `season:${id}`, note: JSON.stringify({ fields: Object.keys(input) }) },
      });
      return toSeasonDto(await this.require(tx, id));
    });
  }

  /**
   * Starts a scheduled season. `startsAt` becomes now when an admin starts it by hand; the timer keeps the
   * scheduled time. Refused while another season is active.
   */
  async start(id: number, admin: AuthUser | null, byHand: boolean): Promise<SeasonDto> {
    return this.prisma.writeTx(async (tx) => {
      const current = await this.require(tx, id);
      if (current.status !== 'scheduled') throw new ConflictException('Only a scheduled season can start');
      const active = await tx.season.findFirst({ where: { status: 'active' }, select: { name: true } });
      if (active) throw new ConflictException(`"${active.name}" is still running. End it first.`);
      const data: Prisma.SeasonUpdateManyMutationInput = { status: 'active' };
      if (byHand) data.startsAt = this.now();
      const res = await tx.season.updateMany({ where: { id, status: 'scheduled' }, data });
      if (res.count !== 1) throw new ConflictException('This season has already changed. Reload and try again.');
      await tx.adminAction.create({
        data: {
          adminId: admin?.id ?? null,
          action: 'season_start',
          target: `season:${id}`,
          note: JSON.stringify({ by: byHand ? 'admin' : 'timer' }),
        },
      });
      return toSeasonDto(await this.require(tx, id));
    });
  }

  /**
   * Ends an active season and writes its standings. Ending an ended season returns it unchanged. An open-ended
   * season (no end time) ends now.
   */
  async end(id: number, admin: AuthUser | null, now: Date = this.now()): Promise<SeasonDto> {
    return this.prisma.writeTx(async (tx) => {
      const current = await this.require(tx, id);
      if (current.status === 'ended') return toSeasonDto(current);
      if (current.status !== 'active') throw new ConflictException('Only an active season can end');
      const ranked = rankBoard(await this.boardRows(current, now, tx));
      const res = await tx.season.updateMany({
        where: { id, status: 'active' },
        data: { status: 'ended', endsAt: current.endsAt ?? now },
      });
      if (res.count !== 1) return toSeasonDto(await this.require(tx, id));
      await this.writeStandings(tx, id, ranked);
      await tx.adminAction.create({
        data: {
          adminId: admin?.id ?? null,
          action: 'season_end',
          target: `season:${id}`,
          note: JSON.stringify({ players: ranked.length, by: admin ? 'admin' : 'timer' }),
        },
      });
      return toSeasonDto(await this.require(tx, id));
    });
  }

  /** Every season, newest first, for the admin table. */
  async listAdmin(query: PageQuery): Promise<Page<SeasonDto>> {
    const [rows, total] = await Promise.all([
      this.prisma.season.findMany({ orderBy: [{ startsAt: 'desc' }, { id: 'desc' }], ...pageArgs(query) }),
      this.prisma.season.count(),
    ]);
    return toPage(rows.map(toSeasonDto), total, query);
  }

  async delete(id: number, admin: AuthUser): Promise<{ ok: true }> {
    await this.prisma.writeTx(async (tx) => {
      const current = await this.require(tx, id);
      if (current.status !== 'scheduled') throw new ConflictException('Only a scheduled season can be deleted');
      const res = await tx.season.deleteMany({ where: { id, status: 'scheduled' } });
      if (res.count !== 1) throw new ConflictException('This season has already changed. Reload and try again.');
      await tx.adminAction.create({
        data: { adminId: admin.id, action: 'season_delete', target: `season:${id}`, note: JSON.stringify({ name: current.name }) },
      });
    });
    return { ok: true };
  }

  async current(): Promise<SeasonDto | null> {
    const row = await this.prisma.season.findFirst({ where: { status: 'active' } });
    return row ? toSeasonDto(row) : null;
  }

  async upcoming(): Promise<SeasonDto[]> {
    const rows = await this.prisma.season.findMany({ where: { status: 'scheduled' }, orderBy: { startsAt: 'asc' } });
    return rows.map(toSeasonDto);
  }

  async past(limit = 20): Promise<SeasonDto[]> {
    const rows = await this.prisma.season.findMany({
      where: { status: 'ended' },
      orderBy: [{ endsAt: 'desc' }, { id: 'desc' }],
      take: limit,
    });
    return rows.map(toSeasonDto);
  }

  /** The board of one season: the stored standings once it has ended, the live board while it runs. */
  async board(slug: string): Promise<{ season: SeasonDto; entries: SeasonBoardEntry[] }> {
    const season = await this.prisma.season.findUnique({ where: { slug } });
    if (!season) throw new NotFoundException('No season with that name');
    if (season.status === 'scheduled') return { season: toSeasonDto(season), entries: [] };
    if (season.status === 'ended') {
      const rows = await this.prisma.seasonResult.findMany({
        where: { seasonId: season.id },
        orderBy: [{ rank: 'asc' }, { userId: 'asc' }],
        select: { rank: true, wpm: true, tier: true, user: { select: { name: true } } },
      });
      return {
        season: toSeasonDto(season),
        entries: rows.map((r) => ({ rank: r.rank, name: r.user.name, wpm: r.wpm, tier: r.tier as Tier })),
      };
    }
    const ranked = rankBoard(await this.boardRows(season, this.now()));
    return { season: toSeasonDto(season), entries: ranked.map(toEntry) };
  }

  /**
   * One pass of the timer (2.6). Ends every active season whose end time has passed, then starts at most one
   * scheduled season whose start time has passed, and only when no season is active. Does nothing when the
   * seasonsAutoAdvance setting is off. Repeating a pass changes nothing the first pass did not already change.
   */
  async tick(now: Date): Promise<void> {
    if (!(await this.settings.get('seasonsAutoAdvance'))) return;
    const expired = await this.prisma.season.findMany({
      where: { status: 'active', endsAt: { lte: now } },
      select: { id: true },
    });
    for (const s of expired) await this.end(s.id, null, now);

    const running = await this.prisma.season.findFirst({ where: { status: 'active' }, select: { id: true } });
    if (running) return;
    const due = await this.prisma.season.findFirst({
      where: { status: 'scheduled', startsAt: { lte: now } },
      orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
      select: { id: true },
    });
    if (!due) return;
    try {
      await this.start(due.id, null, false);
    } catch (err) {
      // Another pass started a season first: the one-active rule holds, so this pass stops quietly.
      if (!(err instanceof ConflictException)) throw err;
    }
  }

  private async writeStandings(tx: Prisma.TransactionClient, seasonId: number, ranked: RankedRow[]): Promise<void> {
    if (ranked.length === 0) return;
    await tx.seasonResult.createMany({
      data: ranked.map((r) => ({ seasonId, userId: r.userId, rank: r.rank, wpm: r.wpm, tier: r.tier })),
    });
  }

  private async require(db: Db, id: number): Promise<Season> {
    const row = await db.season.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('No season with that id');
    return row;
  }

  private async freshSlug(tx: Prisma.TransactionClient): Promise<string> {
    const alphabet = 'abcdefghjkmnpqrstvwxyz23456789';
    for (let attempt = 0; attempt < 5; attempt++) {
      let slug = 'season-';
      for (let i = 0; i < 8; i++) slug += alphabet[Math.floor(Math.random() * alphabet.length)];
      if (!(await tx.season.findUnique({ where: { slug } }))) return slug;
    }
    this.logger.error('Could not find a free season slug');
    throw new ConflictException('Could not create a season right now. Try again.');
  }

  private now(): Date {
    return new Date();
  }
}

function toEntry(r: RankedRow): SeasonBoardEntry {
  return { rank: r.rank, name: r.name, wpm: r.wpm, tier: r.tier };
}
