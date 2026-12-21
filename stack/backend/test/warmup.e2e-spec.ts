import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import type { TestConfig } from '@parrotype/engine';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { PrismaService } from '../src/prisma/prisma.service';
import { base, liveRun, POOL, replayOf, resultFields, typeWords } from './replay.fixtures';
import { applyE2eEnv } from './e2e.env';
import { sessionFor } from './e2e.helpers';

applyE2eEnv();

/** A warm-up counts a UTC day only when its final test is saved and verified (2.6). */
describe('warm-up streak (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let server: App;
  let typist: string;
  const WORDS = POOL.slice(0, 10);
  const config: TestConfig = { ...base, mode: 'words', words: 10, language: 'en' };
  const run = (seed: number) => {
    const state = liveRun(config, WORDS, {}, typeWords(WORDS, seed, { mistakeRate: 0.05, startAt: 0 }));
    return { ...resultFields(config, state, 'words', '10'), warmup: true, replay: replayOf(state) };
  };
  const today = new Date().toISOString().slice(0, 10);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<INestApplication<App>>();
    configureApp(app);
    await app.init();
    server = app.getHttpServer();
    prisma = app.get(PrismaService);
    await prisma.user.create({
      data: { name: 'wu_typist', nameLower: 'wu_typist', email: 'wu_typist@example.com', passwordHash: 'x', emailVerifiedAt: new Date() },
    });
    typist = await sessionFor(app, prisma, 'wu_typist');
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { nameLower: { startsWith: 'wu_' } } });
    await app.close();
  });

  it('records nothing for a warm-up whose result is not verified', async () => {
    const unverified = run(1);
    delete (unverified as { replay?: unknown }).replay;
    await request(server).post('/api/results').set('Cookie', typist).send(unverified).expect(201);
    expect(await prisma.warmupDay.count({ where: { user: { nameLower: 'wu_typist' } } })).toBe(0);
  });

  it('records today once for a verified warm-up, however many are saved that day', async () => {
    await request(server).post('/api/results').set('Cookie', typist).send(run(2)).expect(201);
    await request(server).post('/api/results').set('Cookie', typist).send(run(3)).expect(201);
    const days = await prisma.warmupDay.findMany({ where: { user: { nameLower: 'wu_typist' } } });
    expect(days.map((d) => d.day)).toEqual([today]);
  });

  it('reports the streak: today counts, and the longest run is at least one', async () => {
    const res = await request(server).get('/api/warmup/streak').set('Cookie', typist).expect(200);
    expect(res.body).toEqual({ current: 1, longest: 1, today: true });
  });

  it('needs a session for the streak', async () => {
    await request(server).get('/api/warmup/streak').expect(401);
  });
});
