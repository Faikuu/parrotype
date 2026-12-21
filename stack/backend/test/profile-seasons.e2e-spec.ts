import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { PrismaService } from '../src/prisma/prisma.service';
import { applyE2eEnv } from './e2e.env';

applyE2eEnv();

/** Season records on the public profile (2.6): tier and rank shown, no email, newest first. */
describe('profile season records (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let server: App;
  let userId: number;
  const seasonSlugs = ['pf-winter-2026', 'pf-spring-2026'];

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<INestApplication<App>>();
    configureApp(app);
    await app.init();
    server = app.getHttpServer();
    prisma = app.get(PrismaService);
    const user = await prisma.user.create({
      data: { name: 'pf_typist', nameLower: 'pf_typist', email: 'pf_typist@example.com', passwordHash: 'x' },
    });
    userId = user.id;
    const winter = await prisma.season.create({
      data: { slug: seasonSlugs[0], name: 'Winter 2026', startsAt: new Date('2026-01-01T00:00:00Z'), endsAt: new Date('2026-03-31T00:00:00Z'), status: 'ended' },
    });
    const spring = await prisma.season.create({
      data: { slug: seasonSlugs[1], name: 'Spring 2026', startsAt: new Date('2026-04-01T00:00:00Z'), endsAt: new Date('2026-06-30T00:00:00Z'), status: 'ended' },
    });
    await prisma.seasonResult.create({ data: { seasonId: winter.id, userId, rank: 9, wpm: 80, tier: 'bronze' } });
    await prisma.seasonResult.create({ data: { seasonId: spring.id, userId, rank: 2, wpm: 101.5, tier: 'diamond' } });
  });

  afterAll(async () => {
    await prisma.seasonResult.deleteMany({ where: { userId } });
    await prisma.season.deleteMany({ where: { slug: { in: seasonSlugs } } });
    await prisma.user.deleteMany({ where: { nameLower: { startsWith: 'pf_' } } });
    await app.close();
  });

  it('lists the season records, newest season first, with tier and rank', async () => {
    const res = await request(server).get('/api/users/pf_typist').expect(200);
    expect(res.body.seasons).toEqual([
      { slug: 'pf-spring-2026', name: 'Spring 2026', tier: 'diamond', rank: 2, wpm: 101.5, endsAt: '2026-06-30T00:00:00.000Z' },
      { slug: 'pf-winter-2026', name: 'Winter 2026', tier: 'bronze', rank: 9, wpm: 80, endsAt: '2026-03-31T00:00:00.000Z' },
    ]);
  });

  it('never includes an email on the public profile', async () => {
    const res = await request(server).get('/api/users/pf_typist').expect(200);
    expect(JSON.stringify(res.body)).not.toContain('pf_typist@example.com');
    expect(res.body).not.toHaveProperty('email');
  });

  it('shows an empty list for a user with no season records', async () => {
    await prisma.user.create({
      data: { name: 'pf_newcomer', nameLower: 'pf_newcomer', email: 'pf_newcomer@example.com', passwordHash: 'x' },
    });
    const res = await request(server).get('/api/users/pf_newcomer').expect(200);
    expect(res.body.seasons).toEqual([]);
  });
});
