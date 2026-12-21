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

/** The system settings table (2.6): permission, validation, stored-only-when-changed, reset and audit. */
describe('system settings (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let admin: string;
  let plain: string;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<INestApplication<App>>();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);
    for (const name of ['st_admin', 'st_plain']) {
      await prisma.user.create({
        data: { name, nameLower: name, email: `${name}@example.com`, passwordHash: 'not-used-here' },
      });
    }
    await makeAdministrator(prisma, 'st_admin');
    admin = await sessionFor(app, prisma, 'st_admin');
    plain = await sessionFor(app, prisma, 'st_plain');
  });

  afterAll(async () => {
    await app.close();
  });

  it('refuses every settings route to a user without settings.manage', async () => {
    const server = app.getHttpServer();
    await request(server).get('/api/admin/settings').set('Cookie', plain).expect(403);
    await request(server).patch('/api/admin/settings/maxRacePlayers').set('Cookie', plain).send({ value: 5 }).expect(403);
    await request(server).post('/api/admin/settings/maxRacePlayers/reset').set('Cookie', plain).expect(403);
  });

  it('lists every setting with its default and whether it is at the default', async () => {
    const res = await request(app.getHttpServer()).get('/api/admin/settings').set('Cookie', admin).expect(200);
    const race = res.body.find((s: { key: string }) => s.key === 'maxRacePlayers');
    expect(race).toMatchObject({ default: 8, value: 8, isDefault: true, min: 2, max: 8, type: 'integer' });
    expect(res.body.length).toBeGreaterThanOrEqual(10);
  });

  it('refuses an out-of-range value with a message and stores nothing', async () => {
    const res = await request(app.getHttpServer())
      .patch('/api/admin/settings/maxRacePlayers').set('Cookie', admin).send({ value: 9 }).expect(400);
    expect(JSON.stringify(res.body)).toContain('maxRacePlayers');
    expect(await prisma.systemSetting.count({ where: { key: 'maxRacePlayers' } })).toBe(0);
  });

  it('refuses an unknown setting key', async () => {
    await request(app.getHttpServer()).patch('/api/admin/settings/databaseUrl').set('Cookie', admin).send({ value: 'x' }).expect(400);
  });

  it('stores a changed value, shows it as not default, and removes the row when reset', async () => {
    const server = app.getHttpServer();
    await request(server).patch('/api/admin/settings/maxRacePlayers').set('Cookie', admin).send({ value: 5 }).expect(200);
    const changed = await request(server).get('/api/admin/settings').set('Cookie', admin).expect(200);
    expect(changed.body.find((s: { key: string }) => s.key === 'maxRacePlayers')).toMatchObject({ value: 5, isDefault: false });

    const reset = await request(server).post('/api/admin/settings/maxRacePlayers/reset').set('Cookie', admin).expect(200);
    expect(reset.body).toMatchObject({ value: 8, isDefault: true });
    expect(await prisma.systemSetting.count({ where: { key: 'maxRacePlayers' } })).toBe(0);
  });

  it('audits each change and reset with the admin named', async () => {
    const actions = await request(app.getHttpServer()).get('/api/admin/actions?pageSize=100').set('Cookie', admin).expect(200);
    const kinds = actions.body.items
      .filter((a: { target: string }) => a.target === 'setting:maxRacePlayers')
      .map((a: { action: string; adminName: string }) => `${a.action}:${a.adminName}`);
    expect(kinds).toEqual(expect.arrayContaining(['setting_update:st_admin', 'setting_reset:st_admin']));
  });
});
