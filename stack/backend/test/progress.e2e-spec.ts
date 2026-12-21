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

/** The monthly progress report's rules (2.6): month validation, the account's first month, and the setting. */
describe('progress report (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let server: App;
  let typist: string;
  let admin: string;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<INestApplication<App>>();
    configureApp(app);
    await app.init();
    server = app.getHttpServer();
    prisma = app.get(PrismaService);
    await prisma.user.create({
      data: { name: 'pr_typist', nameLower: 'pr_typist', email: 'pr_typist@example.com', passwordHash: 'x', createdAt: new Date('2026-06-10T00:00:00Z') },
    });
    await prisma.user.create({
      data: { name: 'pr_admin', nameLower: 'pr_admin', email: 'pr_admin@example.com', passwordHash: 'x' },
    });
    await makeAdministrator(prisma, 'pr_admin');
    typist = await sessionFor(app, prisma, 'pr_typist');
    admin = await sessionFor(app, prisma, 'pr_admin');
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { nameLower: { startsWith: 'pr_' } } });
    await app.close();
  });

  it('needs a session', async () => {
    await request(server).get('/api/reports/progress?month=2026-07').expect(401);
  });

  it('refuses a month that has not started, and a month before the account existed', async () => {
    const future = new Date(Date.now() + 62 * 86_400_000).toISOString().slice(0, 7);
    await request(server).get(`/api/reports/progress?month=${future}`).set('Cookie', typist).expect(400);
    await request(server).get('/api/reports/progress?month=2026-05').set('Cookie', typist).expect(400);
  });

  it('refuses a malformed month', async () => {
    await request(server).get('/api/reports/progress?month=2026-13').set('Cookie', typist).expect(400);
    await request(server).get('/api/reports/progress?month=July').set('Cookie', typist).expect(400);
  });

  it('answers a valid month with the report shape', async () => {
    const res = await request(server).get('/api/reports/progress?month=2026-07').set('Cookie', typist).expect(200);
    expect(res.body).toMatchObject({ month: '2026-07', tests: 0, totalTimeMs: 0, wpmChange: null, personalBests: [] });
  });

  it('is unavailable when progressReportsEnabled is off', async () => {
    await request(server).patch('/api/admin/settings/progressReportsEnabled').set('Cookie', admin).send({ value: false }).expect(200);
    await request(server).get('/api/reports/progress?month=2026-07').set('Cookie', typist).expect(404);
    await request(server).post('/api/admin/settings/progressReportsEnabled/reset').set('Cookie', admin).expect(200);
  });
});
