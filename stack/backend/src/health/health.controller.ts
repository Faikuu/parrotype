import { Controller, Get, HttpCode, HttpStatus, Inject, Res } from '@nestjs/common';
import type { Response } from 'express';
import type Redis from 'ioredis';
import { DatabaseProvider, getEnv } from '../config/env';
import { PrismaService } from '../prisma/prisma.service';
import { REDIS } from '../redis/redis.module';

/** off: REDIS_URL is not set. ok: a PING answered. down: it did not, in time. */
export type RedisHealth = 'off' | 'ok' | 'down';

const PING_TIMEOUT_MS = 1000;

@Controller('health')
export class HealthController {
  constructor(
    @Inject(REDIS) private readonly redis: Redis | null,
    private readonly prisma: PrismaService,
  ) {}

  /** Liveness and status. Always 200 while the process runs; Redis state is reported, not enforced. */
  @Get()
  async check(): Promise<{ ok: true; db: DatabaseProvider; redis: RedisHealth }> {
    return { ok: true, db: getEnv().DATABASE_PROVIDER, redis: await this.redisHealth() };
  }

  /**
   * Readiness: 200 when the database answers a trivial query, 503 otherwise.
   * Redis is deliberately left out. It is optional, and a Redis outage only stops shared state.
   */
  @Get('ready')
  @HttpCode(HttpStatus.OK)
  async ready(@Res({ passthrough: true }) res: Response): Promise<{ ok: boolean; db: 'ok' | 'down' }> {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return { ok: true, db: 'ok' };
    } catch {
      res.status(HttpStatus.SERVICE_UNAVAILABLE);
      return { ok: false, db: 'down' };
    }
  }

  private async redisHealth(): Promise<RedisHealth> {
    if (!this.redis) return 'off';
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<'down'>((resolve) => {
      timer = setTimeout(() => resolve('down'), PING_TIMEOUT_MS);
      timer.unref();
    });
    try {
      return await Promise.race([this.redis.ping().then(() => 'ok' as const, () => 'down' as const), timeout]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
}
