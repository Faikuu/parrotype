import type Redis from 'ioredis';
import { checkRedis, sharedStateMode } from './redis-health';

describe('checkRedis', () => {
  it('is off without a client', async () => {
    await expect(checkRedis(null)).resolves.toBe('off');
  });

  it('is ok when PING answers', async () => {
    const redis = { ping: jest.fn().mockResolvedValue('PONG') } as unknown as Redis;
    await expect(checkRedis(redis)).resolves.toBe('ok');
  });

  it('is down when PING fails', async () => {
    const redis = { ping: jest.fn().mockRejectedValue(new Error('refused')) } as unknown as Redis;
    await expect(checkRedis(redis)).resolves.toBe('down');
  });

  it('is down when PING does not answer in time', async () => {
    jest.useFakeTimers();
    try {
      const redis = { ping: jest.fn(() => new Promise(() => undefined)) } as unknown as Redis;
      const pending = checkRedis(redis, 500);
      jest.advanceTimersByTime(500);
      await expect(pending).resolves.toBe('down');
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('sharedStateMode', () => {
  it('is memory without a client and redis with one', () => {
    expect(sharedStateMode(null)).toBe('memory');
    expect(sharedStateMode({} as unknown as Redis)).toBe('redis');
  });
});
