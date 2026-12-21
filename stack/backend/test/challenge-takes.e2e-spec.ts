import { liveRun, replayOf, resultFields, typeWords, base } from './replay.fixtures';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import type { TestConfig } from '@parrotype/engine';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { PrismaService } from '../src/prisma/prisma.service';
import { applyE2eEnv } from './e2e.env';
import { makeAdministrator, sessionFor } from './e2e.helpers';

applyE2eEnv();

/**
 * A verified run of a challenge is a take (2.6). The taker types the challenge's own words, read from the public
 * link, so these runs are what a friend would really submit.
 */
describe('challenge takes (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let server: App;
  let creator: string;
  let taker: string;
  let other: string;
  let moderator: string;
  let slug: string;
  let words: string[];

  const config: TestConfig = { ...base, mode: 'words', words: 10, language: 'en' };

  /** A verified run of the challenge's words, typed by the given seed, as a result body. */
  function run(seed: number, typed: string[] = words) {
    const state = liveRun(config, typed, {}, typeWords(typed, seed, { mistakeRate: 0.05, startAt: 0 }));
    return { ...resultFields(config, state, 'words', '10'), challengeId: slug, replay: replayOf(state) };
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<INestApplication<App>>();
    configureApp(app);
    await app.init();
    server = app.getHttpServer();
    prisma = app.get(PrismaService);
    for (const name of ['tk_creator', 'tk_taker', 'tk_other', 'tk_mod']) {
      await prisma.user.create({
        data: { name, nameLower: name, email: `${name}@example.com`, passwordHash: 'x', emailVerifiedAt: new Date() },
      });
    }
    await prisma.user.update({ where: { nameLower: 'tk_other' }, data: { emailVerifiedAt: null } });
    await makeAdministrator(prisma, 'tk_mod');
    creator = await sessionFor(app, prisma, 'tk_creator');
    taker = await sessionFor(app, prisma, 'tk_taker');
    other = await sessionFor(app, prisma, 'tk_other');
    moderator = await sessionFor(app, prisma, 'tk_mod');
    const made = await request(server).post('/api/challenges').set('Cookie', creator)
      .send({ mode: 'words', mode2: '10', language: 'en' }).expect(201);
    slug = made.body.slug;
    const view = await request(server).get(`/api/challenges/${slug}`).expect(200);
    words = view.body.text.words;
  });

  afterAll(async () => {
    await prisma.challenge.deleteMany({ where: { creator: { nameLower: { startsWith: 'tk_' } } } });
    await prisma.user.deleteMany({ where: { nameLower: { startsWith: 'tk_' } } });
    await app.close();
  });

  it('refuses a run whose words are not the challenge\'s words', async () => {
    const res = await request(server).post('/api/results').set('Cookie', taker)
      .send(run(1, ['not', 'the', 'same', 'words', 'at', 'all', 'here', 'now', 'so', 'no'])).expect(400);
    expect(res.body.message).toBe("This result doesn't match the challenge");
  });

  it('records a verified run of the challenge as a take, and tells the creator', async () => {
    await request(server).post('/api/results').set('Cookie', taker).send(run(2)).expect(201);
    const takes = await prisma.challengeTake.findMany({ where: { challenge: { slug } } });
    expect(takes.length).toBe(1);
    const notes = await request(server).get('/api/notifications?pageSize=50').set('Cookie', creator).expect(200);
    const taken = notes.body.items.find((n: { kind: string }) => n.kind === 'challenge_taken');
    expect(taken).toMatchObject({ data: { by: 'tk_taker' } });
  });

  it('keeps one take per person: a second verified run saves, but adds no second take', async () => {
    await request(server).post('/api/results').set('Cookie', taker).send(run(3)).expect(201);
    expect(await prisma.challengeTake.count({ where: { challenge: { slug }, userId: (await prisma.user.findUniqueOrThrow({ where: { nameLower: 'tk_taker' } })).id } })).toBe(1);
  });

  it('lists verified takers only: an unverified email is left off the takers list', async () => {
    await request(server).post('/api/results').set('Cookie', other).send(run(4)).expect(201);
    const list = await request(server).get(`/api/challenges/${slug}/takers`).expect(200);
    expect(list.body.map((t: { name: string }) => t.name)).toEqual(['tk_taker']);
  });

  it('refuses a take of an expired challenge with 400', async () => {
    const row = await prisma.challenge.findUniqueOrThrow({ where: { slug } });
    await prisma.challenge.update({ where: { id: row.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    const res = await request(server).post('/api/results').set('Cookie', taker).send(run(5)).expect(400);
    expect(res.body.message).toBe('This challenge has expired');
    await prisma.challenge.update({ where: { id: row.id }, data: { expiresAt: new Date(Date.now() + 86_400_000) } });
  });

  it('keeps the admin challenge list for challenges.manage only', async () => {
    await request(server).get('/api/admin/challenges').set('Cookie', taker).expect(403);
    const list = await request(server).get('/api/admin/challenges?q=tk_creator').set('Cookie', moderator).expect(200);
    expect(list.body.items.map((c: { slug: string }) => c.slug)).toContain(slug);
  });
});
