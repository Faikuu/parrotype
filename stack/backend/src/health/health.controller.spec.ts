import type Redis from 'ioredis';
import { HealthController } from './health.controller';
import type { PrismaService } from '../prisma/prisma.service';

jest.mock('../config/env', () => ({ getEnv: () => ({ DATABASE_PROVIDER: 'sqlite' }) }));

function prismaWith(query: () => Promise<unknown>): PrismaService {
  return { $queryRaw: jest.fn(query) } as unknown as PrismaService;
}

function response() {
  return { status: jest.fn() } as unknown as import('express').Response & { status: jest.Mock };
}

describe('HealthController', () => {
  const ok = prismaWith(() => Promise.resolve([{ '1': 1 }]));

  describe('check', () => {
    it('reports redis as off when no client is configured', async () => {
      await expect(new HealthController(null, ok).check()).resolves.toEqual({ ok: true, db: 'sqlite', redis: 'off' });
    });

    it('reports redis as ok when PING answers', async () => {
      const redis = { ping: jest.fn().mockResolvedValue('PONG') } as unknown as Redis;
      await expect(new HealthController(redis, ok).check()).resolves.toMatchObject({ redis: 'ok' });
    });

    it('reports redis as down when PING fails', async () => {
      const redis = { ping: jest.fn().mockRejectedValue(new Error('refused')) } as unknown as Redis;
      await expect(new HealthController(redis, ok).check()).resolves.toMatchObject({ redis: 'down' });
    });

    it('reports redis as down when PING does not answer in time', async () => {
      jest.useFakeTimers();
      try {
        const redis = { ping: jest.fn(() => new Promise(() => undefined)) } as unknown as Redis;
        const pending = new HealthController(redis, ok).check();
        jest.advanceTimersByTime(1000);
        await expect(pending).resolves.toMatchObject({ redis: 'down' });
      } finally {
        jest.useRealTimers();
      }
    });
  });

  describe('ready', () => {
    it('returns ok when the database answers', async () => {
      const res = response();
      await expect(new HealthController(null, ok).ready(res)).resolves.toEqual({ ok: true, db: 'ok' });
      expect(res.status).not.toHaveBeenCalled();
    });

    it('returns 503 when the database query fails', async () => {
      const res = response();
      const down = prismaWith(() => Promise.reject(new Error('connection refused')));
      await expect(new HealthController(null, down).ready(res)).resolves.toEqual({ ok: false, db: 'down' });
      expect(res.status).toHaveBeenCalledWith(503);
    });

    it('ignores redis, which is optional', async () => {
      const res = response();
      const redis = { ping: jest.fn().mockRejectedValue(new Error('down')) } as unknown as Redis;
      await expect(new HealthController(redis, ok).ready(res)).resolves.toEqual({ ok: true, db: 'ok' });
      expect(res.status).not.toHaveBeenCalled();
    });
  });
});
