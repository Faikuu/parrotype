import Redis from 'ioredis';
import { applyE2eEnv } from './e2e.env';

/**
 * With REDIS_URL set, every test file runs under its own REDIS_PREFIX (see applyE2eEnv), so its rate limits and
 * race rooms never see another file's. This removes the file's keys when the file is done.
 */
let client: Redis | null = null;

afterAll(async () => {
  const url = process.env.REDIS_URL;
  const prefix = process.env.REDIS_PREFIX;
  if (url && prefix) {
    client ??= new Redis(url);
    const keys = await client.keys(`${prefix}*`);
    if (keys.length > 0) await client.del(...keys);
  }
  if (client) await client.quit();
  client = null;
});

export { applyE2eEnv };
