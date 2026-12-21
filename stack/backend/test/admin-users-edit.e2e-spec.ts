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

/** Admin edits of a user's email, verification status and reset link (2.6). */
describe('admin edits of a user (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let server: App;
  let admin: string;
  let plain: string;
  let targetId: number;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<INestApplication<App>>();
    configureApp(app);
    await app.init();
    server = app.getHttpServer();
    prisma = app.get(PrismaService);
    for (const name of ['ae_admin', 'ae_plain', 'ae_target', 'ae_other']) {
      const user = await prisma.user.create({
        data: { name, nameLower: name, email: `${name}@example.com`, passwordHash: 'not-used-here' },
        select: { id: true },
      });
      if (name === 'ae_target') targetId = user.id;
    }
    await makeAdministrator(prisma, 'ae_admin');
    admin = await sessionFor(app, prisma, 'ae_admin');
    plain = await sessionFor(app, prisma, 'ae_plain');
  });

  afterAll(async () => {
    await app.close();
  });

  it('refuses an edit to a user without users.edit', async () => {
    await request(server).patch(`/api/admin/users/${targetId}`).set('Cookie', plain).send({ emailVerified: true }).expect(403);
    await request(server).post(`/api/admin/users/${targetId}/send-reset`).set('Cookie', plain).expect(403);
  });

  it('lowercases a new email and stores it', async () => {
    const res = await request(server)
      .patch(`/api/admin/users/${targetId}`).set('Cookie', admin).send({ email: 'AE_Target@Example.COM' }).expect(200);
    expect(res.body.email).toBe('ae_target@example.com');
  });

  it('refuses an email another account already uses, with 409', async () => {
    const res = await request(server)
      .patch(`/api/admin/users/${targetId}`).set('Cookie', admin).send({ email: 'ae_other@example.com' }).expect(409);
    expect(res.body.message).toBe('That email is already in use');
  });

  it('sets and clears the verification status', async () => {
    await request(server).patch(`/api/admin/users/${targetId}`).set('Cookie', admin).send({ emailVerified: true }).expect(200);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: targetId } })).emailVerifiedAt).not.toBeNull();
    await request(server).patch(`/api/admin/users/${targetId}`).set('Cookie', admin).send({ emailVerified: false }).expect(200);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: targetId } })).emailVerifiedAt).toBeNull();
  });

  it('refuses an empty edit', async () => {
    await request(server).patch(`/api/admin/users/${targetId}`).set('Cookie', admin).send({}).expect(400);
  });

  it('sends a reset link: one unused reset token for the user, and an audit row', async () => {
    await request(server).post(`/api/admin/users/${targetId}/send-reset`).set('Cookie', admin).expect(200);
    const tokens = await prisma.authToken.findMany({ where: { userId: targetId, purpose: 'reset', usedAt: null } });
    expect(tokens.length).toBe(1);
    const actions = await prisma.adminAction.findMany({ where: { target: `user:${targetId}`, action: 'user_send_reset' } });
    expect(actions.length).toBe(1);
  });
});
