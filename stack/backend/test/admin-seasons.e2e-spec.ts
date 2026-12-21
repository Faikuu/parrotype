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

/** Season routes (2.6): the public lists and board, and the admin lifecycle with its refusals. */
describe('seasons: public and admin routes (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let server: App;
  let admin: string;
  let plain: string;
  const HOUR = 3_600_000;
  const future = (h: number) => new Date(Date.now() + h * HOUR).toISOString();

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<INestApplication<App>>();
    configureApp(app);
    await app.init();
    server = app.getHttpServer();
    prisma = app.get(PrismaService);
    for (const name of ['as_admin', 'as_plain']) {
      await prisma.user.create({ data: { name, nameLower: name, email: `${name}@example.com`, passwordHash: 'x' } });
    }
    await makeAdministrator(prisma, 'as_admin');
    admin = await sessionFor(app, prisma, 'as_admin');
    plain = await sessionFor(app, prisma, 'as_plain');
  });

  afterAll(async () => {
    await prisma.season.deleteMany({ where: { name: { startsWith: 'AS ' } } });
    await prisma.user.deleteMany({ where: { nameLower: { in: ['as_admin', 'as_plain'] } } });
    await app.close();
  });

  const create = (name: string, startsAt: string, endsAt: string | null = null) =>
    request(server).post('/api/admin/seasons').set('Cookie', admin)
      .send({ name, mode: 'time', mode2: '60', language: 'en', startsAt, endsAt });

  it('refuses every admin season route to a user without seasons.manage', async () => {
    await request(server).get('/api/admin/seasons').set('Cookie', plain).expect(403);
    await request(server).post('/api/admin/seasons').set('Cookie', plain)
      .send({ name: 'AS nope', mode: 'time', mode2: '60', language: 'en', startsAt: future(1) }).expect(403);
  });

  it('creates a scheduled season with a generated slug, and lists it as upcoming publicly', async () => {
    const res = await create('AS Spring', future(24), future(48)).expect(201);
    expect(res.body).toMatchObject({ name: 'AS Spring', status: 'scheduled', mode: 'time', mode2: '60', language: 'en' });
    expect(res.body.slug).toMatch(/^season-[a-z0-9]{8}$/);
    const pub = await request(server).get('/api/seasons').expect(200);
    expect(pub.body.upcoming.map((s: { name: string }) => s.name)).toContain('AS Spring');
  });

  it('refuses an end that is not after the start', async () => {
    // An input error: the schema refuses it (400) before the service is called.
    await create('AS Backwards', future(5), future(4)).expect(400);
  });

  it('starts a season by hand: it becomes current, and a second start is refused while it runs', async () => {
    const first = await create('AS Summer', future(1)).expect(201);
    const second = await create('AS Autumn', future(1)).expect(201);
    await request(server).post(`/api/admin/seasons/${first.body.id}/start`).set('Cookie', admin).expect(200);
    const refused = await request(server).post(`/api/admin/seasons/${second.body.id}/start`).set('Cookie', admin).expect(409);
    expect(refused.body.message).toContain('AS Summer');
    const current = await request(server).get('/api/seasons').expect(200);
    expect(current.body.current.name).toBe('AS Summer');
    expect((await prisma.season.findUniqueOrThrow({ where: { id: second.body.id } })).status).toBe('scheduled');
  });

  it('refuses an edit to an active season, and a slug in any edit', async () => {
    const active = await prisma.season.findFirstOrThrow({ where: { name: 'AS Summer' } });
    await request(server).patch(`/api/admin/seasons/${active.id}`).set('Cookie', admin).send({ name: 'AS changed' }).expect(409);
    const scheduled = await prisma.season.findFirstOrThrow({ where: { name: 'AS Autumn' } });
    await request(server).patch(`/api/admin/seasons/${scheduled.id}`).set('Cookie', admin).send({ slug: 'nope' }).expect(400);
  });

  it('deletes a scheduled season and audits it; an active season cannot be deleted', async () => {
    const doomed = await prisma.season.findFirstOrThrow({ where: { name: 'AS Spring' } });
    await request(server).delete(`/api/admin/seasons/${doomed.id}`).set('Cookie', admin).expect(200);
    const active = await prisma.season.findFirstOrThrow({ where: { name: 'AS Summer' } });
    await request(server).delete(`/api/admin/seasons/${active.id}`).set('Cookie', admin).expect(409);
    const actions = await prisma.adminAction.findMany({ where: { action: 'season_delete', target: `season:${doomed.id}` } });
    expect(actions.length).toBe(1);
  });

  it('ends a running season by hand and serves its standings', async () => {
    const active = await prisma.season.findFirstOrThrow({ where: { name: 'AS Summer' } });
    const ended = await request(server).post(`/api/admin/seasons/${active.id}/end`).set('Cookie', admin).expect(200);
    expect(ended.body.status).toBe('ended');
    const board = await request(server).get(`/api/seasons/${ended.body.slug}/leaderboard`).expect(200);
    expect(board.body.entries).toEqual([]);
    const list = await request(server).get('/api/seasons').expect(200);
    expect(list.body.past.map((s: { name: string }) => s.name)).toContain('AS Summer');
  });
});
