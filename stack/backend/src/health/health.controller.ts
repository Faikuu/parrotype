import { Controller, Get, Inject } from '@nestjs/common';
import type Redis from 'ioredis';
import { DatabaseProvider, getEnv } from '../config/env';
import { REDIS } from '../redis/redis.module';

/** off: REDIS_URL is not set. ok: a PING answered. down: it did not, in time. */
export type RedisHealth = 'off' | 'ok' | 'down';

const PING_TIMEOUT_MS = 1000;

@Controller('health')
export class HealthController {
  constructor(@Inject(REDIS) private readonly redis: Redis | null) {}

  @Get()
  async check(): Promise<{ ok: true; db: DatabaseProvider; redis: RedisHealth }> {
    return { ok: true, db: getEnv().DATABASE_PROVIDER, redis: await this.redisHealth() };
  }

  /** Redis is optional, so this only reports. The API stays up when Redis is down; it only stops sharing state. */
  private async redisHealth(): Promise<RedisHealth> {
    if (!this.redis) return 'off';
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<'down'>((resolve) => {
      timer = setTimeout(() => resolve('down'), PING_TIMEOUT_MS);
      timer.unref();
    });
    try {
      const pong = await Promise.race([this.redis.ping().then(() => 'ok' as const, () => 'down' as const), timeout]);
      return pong;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
}
