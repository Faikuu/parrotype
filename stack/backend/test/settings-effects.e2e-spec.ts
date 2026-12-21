import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { PrismaService } from '../src/prisma/prisma.service';
import { applyE2eEnv } from './e2e.env';
import { makeAdministrator, sessionFor } from './e2e.helpers';

applyE2eEnv();

/**
 * Each setting changes the behaviour it names (2.6). Every change goes through the admin API and is undone
 * in afterAll: the database is shared by the e2e files, so a leftover setting would leak into them.
 */
describe('settings change behaviour (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let admin: string;
  let server: App;

  const setSetting = (key: string, value: unknown) =>
    request(server).patch(`/api/admin/settings/${key}`).set('Cookie', admin).send({ value }).expect(200);
  const resetSetting = (key: string) =>
    request(server).post(`/api/admin/settings/${key}/reset`).set('Cookie', admin).expect(200);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<INestApplication<App>>();
    configureApp(app);
    await app.init();
    server = app.getHttpServer();
    prisma = app.get(PrismaService);
    await prisma.user.create({
      data: { name: 'se_admin', nameLower: 'se_admin', email: 'se_admin@example.com', passwordHash: 'not-used-here' },
    });
    await makeAdministrator(prisma, 'se_admin');
    admin = await sessionFor(app, prisma, 'se_admin');
  });

  afterAll(async () => {
    for (const key of ['registrationOpen', 'racesEnabled', 'dailyEnabled', 'leaderboardDefaultVerifiedOnly', 'announcementsMaxActive']) {
      await resetSetting(key);
    }
    await prisma.announcement.deleteMany({ where: { message: { startsWith: 'se-test' } } });
    // Other files expect exact boards and user lists: remove everything this file created (cascades to results).
    await prisma.user.deleteMany({ where: { nameLower: { in: ['se_admin', 'se_board', 'se_newcomer'] } } });
    await app.close();
  });

  it('closes registration when registrationOpen is off', async () => {
    await setSetting('registrationOpen', false);
    const res = await request(server)
      .post('/api/auth/register')
      .send({ name: 'se_newcomer', email: 'se_newcomer@example.com', password: 'correct-horse-battery' })
      .expect(403);
    expect(res.body.message).toBe('Registration is closed');
    await resetSetting('registrationOpen');
    await request(server)
      .post('/api/auth/register')
      .send({ name: 'se_newcomer', email: 'se_newcomer@example.com', password: 'correct-horse-battery' })
      .expect(201);
  });

  it('refuses to create a race when racesEnabled is off', async () => {
    await setSetting('racesEnabled', false);
    const res = await request(server).post('/api/races').send({ language: 'en' }).expect(403);
    expect(res.body.message).toBe('Races are closed');
    await resetSetting('racesEnabled');
  });

  it('hides the daily board when dailyEnabled is off', async () => {
    await setSetting('dailyEnabled', false);
    await request(server).get('/api/daily').expect(404);
    await resetSetting('dailyEnabled');
    await request(server).get('/api/daily').expect(200);
  });

  it('includes unverified results on the default board when leaderboardDefaultVerifiedOnly is off', async () => {
    const user = await prisma.user.create({
      data: {
        name: 'se_board', nameLower: 'se_board', email: 'se_board@example.com', passwordHash: 'not-used-here',
        emailVerifiedAt: new Date(),
      },
    });
    const base = { userId: user.id, mode: 'time', mode2: '60', language: 'en', rawWpm: 80, accuracy: 97, consistency: 90,
      durationMs: 60000, correctChars: 300, incorrectChars: 5, extraChars: 0, missedChars: 0, punctuation: false, numbers: false };
    await prisma.result.create({ data: { ...base, wpm: 77, verified: false } });
    const path = '/api/leaderboard?mode=time&mode2=60&language=en';
    const verifiedOnly = await request(server).get(path).expect(200);
    expect(verifiedOnly.body.map((e: { wpm: number }) => e.wpm)).not.toContain(77);
    await setSetting('leaderboardDefaultVerifiedOnly', false);
    const all = await request(server).get(path).expect(200);
    expect(all.body.map((e: { wpm: number }) => e.wpm)).toContain(77);
    // An explicit verified=true still shows only verified results.
    const explicit = await request(server).get(`${path}&verified=true`).expect(200);
    expect(explicit.body.map((e: { wpm: number }) => e.wpm)).not.toContain(77);
    await resetSetting('leaderboardDefaultVerifiedOnly');
  });

  it('shows no more active announcements than announcementsMaxActive', async () => {
    const now = Date.now();
    for (const n of [1, 2]) {
      await prisma.announcement.create({
        data: { message: `se-test ${n}`, level: 'info', startsAt: new Date(now - 60_000), createdBy: null },
      });
    }
    await setSetting('announcementsMaxActive', 1);
    const res = await request(server).get('/api/announcements/active').expect(200);
    expect(res.body.length).toBe(1);
    await resetSetting('announcementsMaxActive');
  });
});
