import Redis from 'ioredis';
import { RedisThrottlerStorage } from './redis-throttler.storage';

/** Runs against a real Redis when REDIS_TEST_URL is set (for example redis://127.0.0.1:6379). */
const url = process.env.REDIS_TEST_URL;

describe('RedisThrottlerStorage (mapping)', () => {
  it('maps the script reply onto the throttler record and scopes keys by throttler name', async () => {
    const eval_ = jest.fn().mockResolvedValue([3, 59000, 1, 30000]);
    const storage = new RedisThrottlerStorage({ eval: eval_ } as unknown as Redis);

    const record = await storage.increment('1.2.3.4', 60000, 10, 15000, 'default');

    expect(record).toEqual({ totalHits: 3, timeToExpire: 59000, isBlocked: true, timeToBlockExpire: 30000 });
    const args = eval_.mock.calls[0];
    expect(args.slice(1)).toEqual([2, 'throttle:default:1.2.3.4', 'throttle:default:1.2.3.4:block', '60000', '10', '15000']);
  });

  it('clamps negative TTLs to zero', async () => {
    const storage = new RedisThrottlerStorage({ eval: jest.fn().mockResolvedValue([1, -1, 0, -1]) } as unknown as Redis);
    const record = await storage.increment('k', 60000, 10, 0, 'default');
    expect(record).toEqual({ totalHits: 1, timeToExpire: 0, isBlocked: false, timeToBlockExpire: 0 });
  });
});

(url ? describe : describe.skip)('RedisThrottlerStorage (real Redis)', () => {
  let client: Redis;
  let storage: RedisThrottlerStorage;

  beforeAll(() => {
    client = new Redis(url as string, { lazyConnect: false });
    storage = new RedisThrottlerStorage(client);
  });

  afterAll(async () => {
    await client.quit();
  });

  beforeEach(async () => {
    const keys = await client.keys('throttle:test:*');
    if (keys.length) await client.del(...keys);
  });

  it('counts hits across storage instances, so two servers share one limit', async () => {
    const other = new RedisThrottlerStorage(client);
    await storage.increment('client-a', 60000, 3, 0, 'test');
    await other.increment('client-a', 60000, 3, 0, 'test');
    const third = await storage.increment('client-a', 60000, 3, 0, 'test');
    expect(third.totalHits).toBe(3);
    expect(third.isBlocked).toBe(false);
  });

  it('blocks once the limit is passed and keeps the block for the block duration', async () => {
    for (let i = 0; i < 3; i++) await storage.increment('client-b', 60000, 3, 5000, 'test');
    const over = await storage.increment('client-b', 60000, 3, 5000, 'test');
    expect(over.isBlocked).toBe(true);
    expect(over.timeToBlockExpire).toBeGreaterThan(0);
    expect(over.timeToBlockExpire).toBeLessThanOrEqual(5000);
  });

  it('resets the count when the window expires', async () => {
    await storage.increment('client-c', 200, 1, 0, 'test');
    await new Promise((r) => setTimeout(r, 300));
    const fresh = await storage.increment('client-c', 200, 1, 0, 'test');
    expect(fresh.totalHits).toBe(1);
  });
});
