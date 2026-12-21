import { ConflictException, INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { PrismaService } from '../src/prisma/prisma.service';
import { SeasonsService } from '../src/seasons/seasons.service';
import { SettingsService } from '../src/settings/settings.service';
import { applyE2eEnv } from './e2e.env';

applyE2eEnv();

const HOUR = 3_600_000;

/**
 * The season rules that the timer relies on (2.6): a due season starts, an expired one ends and writes its
 * standings once, an open-ended season never ends by itself, one season runs at a time, and the setting turns
 * the timer's work off. Times are passed to tick() directly, so nothing waits for the clock.
 */
describe('seasons: the timer rules (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let seasons: SeasonsService;
  let settings: SettingsService;
  const now = new Date(Date.UTC(2027, 0, 15, 12));
  const created: number[] = [];

  async function season(data: { slug: string; startsAt: Date; endsAt: Date | null; status: string }) {
    const row = await prisma.season.create({
      data: { name: data.slug, mode: 'time', mode2: '60', language: 'en', ...data },
    });
    created.push(row.id);
    return row;
  }

  async function verifiedUser(name: string) {
    return prisma.user.create({
      data: {
        name, nameLower: name, email: `${name}@example.com`, passwordHash: 'not-used-here', emailVerifiedAt: now,
      },
      select: { id: true },
    });
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<INestApplication<App>>();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);
    seasons = app.get(SeasonsService);
    settings = app.get(SettingsService);
  });

  afterAll(async () => {
    await prisma.seasonResult.deleteMany({ where: { seasonId: { in: created } } });
    await prisma.season.deleteMany({ where: { id: { in: created } } });
    await prisma.user.deleteMany({ where: { nameLower: { startsWith: 'sn_' } } });
    await app.close();
  });

  it('starts a scheduled season whose start time has passed, and keeps its scheduled start time', async () => {
    const due = await season({ slug: 'sn-due', startsAt: new Date(now.getTime() - HOUR), endsAt: null, status: 'scheduled' });
    await seasons.tick(now);
    const after = await prisma.season.findUniqueOrThrow({ where: { id: due.id } });
    expect(after.status).toBe('active');
    expect(after.startsAt.getTime()).toBe(due.startsAt.getTime());
    await prisma.season.update({ where: { id: due.id }, data: { status: 'ended', endsAt: now } });
  });

  it('ends an expired season once and writes its standings once, however often the timer runs', async () => {
    const start = new Date(now.getTime() - 2 * HOUR);
    const ended = await season({ slug: 'sn-expired', startsAt: start, endsAt: new Date(now.getTime() - HOUR), status: 'active' });
    const a = await verifiedUser('sn_alpha');
    const b = await verifiedUser('sn_beta');
    const base = { mode: 'time', mode2: '60', language: 'en', verified: true, createdAt: new Date(start.getTime() + HOUR),
      rawWpm: 90, accuracy: 97, consistency: 90, durationMs: 60000, correctChars: 300, incorrectChars: 5, extraChars: 0,
      missedChars: 0, punctuation: false, numbers: false };
    await prisma.result.create({ data: { ...base, userId: a.id, wpm: 80 } });
    await prisma.result.create({ data: { ...base, userId: b.id, wpm: 95 } });

    await seasons.tick(now);
    await seasons.tick(now);

    const after = await prisma.season.findUniqueOrThrow({ where: { id: ended.id } });
    expect(after.status).toBe('ended');
    const standings = await prisma.seasonResult.findMany({ where: { seasonId: ended.id }, orderBy: { rank: 'asc' } });
    expect(standings.map((s) => [s.userId, s.rank, s.tier])).toEqual([[b.id, 1, 'master'], [a.id, 2, 'bronze']]);
  });

  it('never ends an open-ended active season by itself', async () => {
    const open = await season({ slug: 'sn-open', startsAt: new Date(now.getTime() - HOUR), endsAt: null, status: 'active' });
    await seasons.tick(new Date(now.getTime() + 365 * 24 * HOUR));
    expect((await prisma.season.findUniqueOrThrow({ where: { id: open.id } })).status).toBe('active');
    await seasons.end(open.id, null, now);
  });

  it('refuses to start a season while another one is active, and changes neither', async () => {
    const running = await season({ slug: 'sn-running', startsAt: new Date(now.getTime() - HOUR), endsAt: null, status: 'active' });
    const waiting = await season({ slug: 'sn-waiting', startsAt: new Date(now.getTime() - HOUR), endsAt: null, status: 'scheduled' });
    await expect(seasons.start(waiting.id, null, true)).rejects.toBeInstanceOf(ConflictException);
    await seasons.tick(now);
    expect((await prisma.season.findUniqueOrThrow({ where: { id: waiting.id } })).status).toBe('scheduled');
    expect((await prisma.season.findUniqueOrThrow({ where: { id: running.id } })).status).toBe('active');
    await seasons.end(running.id, null, now);
  });

  it('does nothing when seasonsAutoAdvance is off', async () => {
    const admin = await prisma.user.create({
      data: { name: 'sn_admin', nameLower: 'sn_admin', email: 'sn_admin@example.com', passwordHash: 'x' }, select: { id: true },
    });
    await settings.update('seasonsAutoAdvance', false, { id: admin.id });
    const due = await season({ slug: 'sn-off', startsAt: new Date(now.getTime() - HOUR), endsAt: null, status: 'scheduled' });
    await seasons.tick(now);
    expect((await prisma.season.findUniqueOrThrow({ where: { id: due.id } })).status).toBe('scheduled');
    await settings.reset('seasonsAutoAdvance', { id: admin.id });
  });
});
