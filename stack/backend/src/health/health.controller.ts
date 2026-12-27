import { Controller, Get, HttpCode, HttpStatus, Inject, Res } from '@nestjs/common';
import type { Response } from 'express';
import type Redis from 'ioredis';
import { DatabaseProvider, getEnv } from '../config/env';
import { PrismaService } from '../prisma/prisma.service';
import { REDIS } from '../redis/redis.module';
import { checkRedis, type RedisHealth } from '../redis/redis-health';

export type { RedisHealth } from '../redis/redis-health';

@Controller('health')
export class HealthController {
  constructor(
    @Inject(REDIS) private readonly redis: Redis | null,
    private readonly prisma: PrismaService,
  ) {}

  /** Liveness and status. Always 200 while the process runs; Redis state is reported, not enforced. */
  @Get()
  async check(): Promise<{ ok: true; db: DatabaseProvider; redis: RedisHealth }> {
    return { ok: true, db: getEnv().DATABASE_PROVIDER, redis: await checkRedis(this.redis) };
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
}
