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

/** Challenge creation, sharing and deletion (2.6): server-built text, limits, banned and deleted creators. */
describe('challenges: create, share and delete (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let server: App;
  let creator: string;
  let stranger: string;
  let admin: string;
  let slug: string;
  let id: number;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<INestApplication<App>>();
    configureApp(app);
    await app.init();
    server = app.getHttpServer();
    prisma = app.get(PrismaService);
    for (const name of ['ch_creator', 'ch_stranger', 'ch_admin']) {
      await prisma.user.create({ data: { name, nameLower: name, email: `${name}@example.com`, passwordHash: 'x' } });
    }
    await makeAdministrator(prisma, 'ch_admin');
    creator = await sessionFor(app, prisma, 'ch_creator');
    stranger = await sessionFor(app, prisma, 'ch_stranger');
    admin = await sessionFor(app, prisma, 'ch_admin');
  });

  afterAll(async () => {
    await prisma.challenge.deleteMany({ where: { creator: { nameLower: { startsWith: 'ch_' } } } });
    await prisma.user.deleteMany({ where: { nameLower: { startsWith: 'ch_' } } });
    await app.close();
  });

  it('refuses a signed-out creator', async () => {
    await request(server).post('/api/challenges').send({ mode: 'words', mode2: '25', language: 'en' }).expect(401);
  });

  it('refuses a request that carries its own text', async () => {
    await request(server).post('/api/challenges').set('Cookie', creator)
      .send({ mode: 'words', mode2: '25', language: 'en', text: 'my own words' }).expect(400);
  });

  it('creates a challenge whose text the server built, and returns its link', async () => {
    const res = await request(server).post('/api/challenges').set('Cookie', creator)
      .send({ mode: 'words', mode2: '25', language: 'en', scoreToBeat: 80 }).expect(201);
    expect(res.body.slug).toMatch(/^[a-z0-9]{10}$/);
    slug = res.body.slug;
    id = res.body.id;
    const view = await request(server).get(`/api/challenges/${slug}`).expect(200);
    expect(view.body.text.words).toHaveLength(25);
    expect(view.body).toMatchObject({ mode: 'words', language: 'en', creator: 'ch_creator', scoreToBeat: 80, takeable: true });
  });

  it('lets anyone read a challenge by its link, without signing in', async () => {
    await request(server).get(`/api/challenges/${slug}`).expect(200);
    await request(server).get('/api/challenges/nosuchlink').expect(404);
  });

  it('refuses a creator past the active limit with 409', async () => {
    for (let i = 0; i < 19; i++) {
      await request(server).post('/api/challenges').set('Cookie', creator).send({ mode: 'words', mode2: '10', language: 'en' }).expect(201);
    }
    const refused = await request(server).post('/api/challenges').set('Cookie', creator)
      .send({ mode: 'words', mode2: '10', language: 'en' }).expect(409);
    expect(refused.body.message).toContain('active challenges');
  });

  it('shows a deleted creator as "deleted user"', async () => {
    const user = await prisma.user.findUniqueOrThrow({ where: { nameLower: 'ch_creator' }, select: { id: true } });
    const mine = await prisma.challenge.findFirstOrThrow({ where: { creatorId: user.id, slug }, select: { id: true } });
    await prisma.user.update({ where: { id: user.id }, data: { bannedAt: null } });
    await prisma.challenge.update({ where: { id: mine.id }, data: { creatorId: null } });
    const view = await request(server).get(`/api/challenges/${slug}`).expect(200);
    expect(view.body.creator).toBe('deleted user');
    await prisma.challenge.update({ where: { id: mine.id }, data: { creatorId: user.id } });
  });

  it('hides a banned creator\'s challenge from visitors, and shows it to a moderator', async () => {
    const user = await prisma.user.findUniqueOrThrow({ where: { nameLower: 'ch_creator' }, select: { id: true } });
    await prisma.user.update({ where: { id: user.id }, data: { bannedAt: new Date() } });
    await request(server).get(`/api/challenges/${slug}`).expect(404);
    await request(server).get(`/api/challenges/${slug}`).set('Cookie', stranger).expect(404);
    await request(server).get(`/api/challenges/${slug}`).set('Cookie', admin).expect(200);
    await prisma.user.update({ where: { id: user.id }, data: { bannedAt: null } });
  });

  it('lets only the creator or a moderator delete, and deletion is soft', async () => {
    await request(server).delete(`/api/challenges/${id}`).set('Cookie', stranger).expect(403);
    await request(server).delete(`/api/challenges/${id}`).set('Cookie', creator).expect(200);
    await request(server).get(`/api/challenges/${slug}`).expect(404);
    const row = await prisma.challenge.findUniqueOrThrow({ where: { id } });
    expect(row.deletedAt).not.toBeNull();
  });
});
