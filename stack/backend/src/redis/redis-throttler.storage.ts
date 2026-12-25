import type { ThrottlerStorage } from '@nestjs/throttler';
import type Redis from 'ioredis';

/** Same shape as @nestjs/throttler's ThrottlerStorageRecord, which the package does not export from its index. */
export interface ThrottlerStorageRecord {
  totalHits: number;
  timeToExpire: number;
  isBlocked: boolean;
  timeToBlockExpire: number;
}

/**
 * Counts hits and blocks in Redis, so every API server shares one limit per client.
 *
 * KEYS[1] is the hit counter, KEYS[2] the block flag. ARGV: ttl ms, limit, block ms.
 * Returns { hits, ttl ms, blocked (0 or 1), block ttl ms }. One script keeps the count and the block atomic.
 */
const INCREMENT_SCRIPT = `
local hits = redis.call('INCR', KEYS[1])
if hits == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
local ttl = redis.call('PTTL', KEYS[1])
local blockTtl = redis.call('PTTL', KEYS[2])
if blockTtl > 0 then return {hits, ttl, 1, blockTtl} end
if hits > tonumber(ARGV[2]) and tonumber(ARGV[3]) > 0 then
  redis.call('SET', KEYS[2], '1', 'PX', ARGV[3])
  return {hits, ttl, 1, tonumber(ARGV[3])}
end
return {hits, ttl, 0, 0}
`;

export class RedisThrottlerStorage implements ThrottlerStorage {
  constructor(
    private readonly client: Redis,
    private readonly prefix = '',
  ) {}

  async increment(
    key: string,
    ttl: number,
    limit: number,
    blockDuration: number,
    throttlerName: string,
  ): Promise<ThrottlerStorageRecord> {
    const scopedKey = `${this.prefix}throttle:${throttlerName}:${key}`;
    const raw = (await this.client.eval(
      INCREMENT_SCRIPT,
      2,
      scopedKey,
      `${scopedKey}:block`,
      String(ttl),
      String(limit),
      String(blockDuration),
    )) as [number, number, number, number];
    const [hits, timeToExpire, blocked, timeToBlockExpire] = raw;
    return {
      totalHits: hits,
      timeToExpire: Math.max(timeToExpire, 0),
      isBlocked: blocked === 1,
      timeToBlockExpire: Math.max(timeToBlockExpire, 0),
    };
  }
}
