import type { PrismaService } from '../prisma/prisma.service';
import type { RoomClosedEvent } from './room.service';
import { RoomService } from './room.service';
import { RedisRoomStore } from './room-store';
import Redis from 'ioredis';
import { DISCONNECT_GRACE_MS } from './races.protocol';

/** Two servers sharing one Redis. Runs when REDIS_TEST_URL is set (for example redis://127.0.0.1:6379). */
const url = process.env.REDIS_TEST_URL;

const prismaStub = {
  quote: {
    count: async () => 1,
    findFirst: async () => ({ text: 'hello world', source: 'test' }),
  },
} as unknown as PrismaService;

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function until(check: () => boolean, ms = 2000): Promise<void> {
  const end = Date.now() + ms;
  while (!check()) {
    if (Date.now() > end) throw new Error('timed out');
    await wait(10);
  }
}

(url ? describe : describe.skip)('RoomService on two servers sharing Redis', () => {
  let cleanup: Redis;
  let clock: { t: number };
  let a: RoomService;
  let b: RoomService;
  let clientA: Redis;
  let clientB: Redis;

  const build = async (client: Redis): Promise<RoomService> => {
    const service = new RoomService(
      prismaStub,
      { clock: () => clock.t, countdownMs: 3000 },
      new RedisRoomStore(client),
    );
    await service.onModuleInit();
    return service;
  };

  beforeAll(() => {
    cleanup = new Redis(url as string);
  });

  afterAll(async () => {
    await cleanup.quit();
  });

  beforeEach(async () => {
    const keys = await cleanup.keys('race:*');
    if (keys.length) await cleanup.del(...keys);
    clock = { t: 1_000_000 };
    clientA = new Redis(url as string);
    clientB = new Redis(url as string);
    a = await build(clientA);
    b = await build(clientB);
  });

  afterEach(async () => {
    await a.onModuleDestroy();
    await b.onModuleDestroy();
    await clientA.quit().catch(() => undefined);
    await clientB.quit().catch(() => undefined);
  });

  it('a room made on one server can be joined and seen from the other', async () => {
    const id = await a.create('en');
    const host = await a.join(id, 'a1', { user: null, guestName: 'ann' });
    const guest = await b.join(id, 'b1', { user: null, guestName: 'bea' });

    expect(host.playerId).not.toBe(guest.playerId);
    const fromB = (await b.view(id))!;
    expect(fromB.players.map((p) => p.name)).toEqual(['guest ann', 'guest bea']);
    expect((await a.view(id))!.players).toHaveLength(2);
  });

  it('announces a change to the other server, which then reaches its own sockets only', async () => {
    const id = await a.create('en');
    await a.join(id, 'a1', { user: null, guestName: 'ann' });
    await b.join(id, 'b1', { user: null, guestName: 'bea' });

    const changedOnA: string[] = [];
    a.on('changed', (roomId: string) => changedOnA.push(roomId));
    await b.progress('b1', 0, 0);
    await a.start('a1');

    await until(() => changedOnA.includes(id));
    expect(await a.memberConnIds(id)).toEqual(['a1']);
    expect(await b.memberConnIds(id)).toEqual(['b1']);
  });

  it('runs the countdown and the race on whichever server is asked, from the shared clock', async () => {
    const id = await a.create('en');
    await a.join(id, 'a1', { user: null, guestName: 'ann' });
    await b.join(id, 'b1', { user: null, guestName: 'bea' });
    await a.start('a1');

    expect((await b.view(id))!.status).toBe('countdown');
    clock.t += 3000;
    expect((await b.view(id))!.status).toBe('racing');
  });

  it('closes a room on one server and tells the other server its own seated sockets', async () => {
    const id = await a.create('en');
    await a.join(id, 'a1', { user: null, guestName: 'ann' });
    await b.join(id, 'b1', { user: null, guestName: 'bea' });

    const closedOnB: RoomClosedEvent[] = [];
    b.on('closed', (e: RoomClosedEvent) => closedOnB.push(e));
    expect(await a.closeRoom(id, 'moderator')).toBe(true);

    await until(() => closedOnB.length > 0);
    expect(closedOnB).toEqual([{ roomId: id, connIds: ['b1'], reason: 'moderator' }]);
    expect(await b.view(id)).toBeNull();
    expect(await a.roomCount()).toBe(0);
  });

  it('expires a disconnected seat on whichever server runs the sweep, once', async () => {
    const id = await a.create('en');
    await a.join(id, 'a1', { user: null, guestName: 'ann' });
    await b.join(id, 'b1', { user: null, guestName: 'bea' });
    await a.start('a1');
    clock.t += 3000;
    await b.disconnect('b1');

    clock.t += DISCONNECT_GRACE_MS;
    await Promise.all([a.sweep(), b.sweep()]);
    expect((await a.view(id))!.players.map((p) => p.name)).toEqual(['guest ann']);
  });
});
