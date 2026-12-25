import { Global, Inject, Module, OnModuleDestroy } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import Redis from 'ioredis';
import { getEnv } from '../config/env';

/** Injection token for the shared Redis client. The provider's value is null when REDIS_URL is not set. */
export const REDIS = Symbol('REDIS');

/**
 * The key prefix for one app instance. REDIS_ISOLATE_APPS=1 (set only by the e2e tests) adds a fresh segment per
 * instance, so an app built inside a test starts with empty limits, as an in-memory app does.
 */
export function appKeyPrefix(): string {
  const base = getEnv().REDIS_PREFIX;
  return process.env.REDIS_ISOLATE_APPS === '1' ? `${base}${randomBytes(4).toString('hex')}:` : base;
}

/**
 * Creates the shared client from REDIS_URL, or null when Redis is not configured. Callers fall back to in-memory
 * state when the value is null, which is correct for a single server only.
 */
export function createRedisClient(url: string | null): Redis | null {
  if (url === null) return null;
  return new Redis(url, { maxRetriesPerRequest: 3, enableOfflineQueue: true });
}

@Global()
@Module({
  providers: [
    {
      provide: REDIS,
      useFactory: (): Redis | null => createRedisClient(getEnv().REDIS_URL),
    },
  ],
  exports: [REDIS],
})
export class RedisModule implements OnModuleDestroy {
  constructor(@Inject(REDIS) private readonly client: Redis | null) {}

  async onModuleDestroy(): Promise<void> {
    if (this.client) await this.client.quit();
  }
}
