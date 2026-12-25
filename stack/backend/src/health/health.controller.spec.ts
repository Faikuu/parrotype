import type Redis from 'ioredis';
import { HealthController } from './health.controller';

jest.mock('../config/env', () => ({ getEnv: () => ({ DATABASE_PROVIDER: 'sqlite' }) }));

describe('HealthController', () => {
  it('reports redis as off when no client is configured', async () => {
    await expect(new HealthController(null).check()).resolves.toEqual({ ok: true, db: 'sqlite', redis: 'off' });
  });

  it('reports redis as ok when PING answers', async () => {
    const redis = { ping: jest.fn().mockResolvedValue('PONG') } as unknown as Redis;
    await expect(new HealthController(redis).check()).resolves.toMatchObject({ redis: 'ok' });
  });

  it('reports redis as down when PING fails', async () => {
    const redis = { ping: jest.fn().mockRejectedValue(new Error('refused')) } as unknown as Redis;
    await expect(new HealthController(redis).check()).resolves.toMatchObject({ redis: 'down' });
  });

  it('reports redis as down when PING does not answer in time', async () => {
    jest.useFakeTimers();
    try {
      const redis = { ping: jest.fn(() => new Promise(() => undefined)) } as unknown as Redis;
      const pending = new HealthController(redis).check();
      jest.advanceTimersByTime(1000);
      await expect(pending).resolves.toMatchObject({ redis: 'down' });
    } finally {
      jest.useRealTimers();
    }
  });
});
