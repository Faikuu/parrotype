import type Redis from 'ioredis';

/** off: REDIS_URL is not set. ok: a PING answered. down: it did not, in time. */
export type RedisHealth = 'off' | 'ok' | 'down';

/**
 * Where shared state lives: 'redis' when REDIS_URL is set (rate limits and race rooms are shared across servers),
 * otherwise 'memory' (one server only).
 */
export type SharedStateMode = 'redis' | 'memory';

export const PING_TIMEOUT_MS = 1000;

/** Checks Redis with a PING that gives up after timeoutMs. Never throws. */
export async function checkRedis(redis: Redis | null, timeoutMs: number = PING_TIMEOUT_MS): Promise<RedisHealth> {
  if (!redis) return 'off';
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<'down'>((resolve) => {
    timer = setTimeout(() => resolve('down'), timeoutMs);
    timer.unref();
  });
  try {
    return await Promise.race([redis.ping().then(() => 'ok' as const, () => 'down' as const), timeout]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function sharedStateMode(redis: Redis | null): SharedStateMode {
  return redis ? 'redis' : 'memory';
}
