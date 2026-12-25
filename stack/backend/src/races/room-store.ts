import { randomBytes } from 'node:crypto';
import type Redis from 'ioredis';
import type { Language } from '../common/domain';
import type { RoomStatus } from './races.protocol';

export interface Player {
  id: string;
  /** Reclaims the seat from any connection, guest or signed in. Never sent in a RoomView. */
  token: string;
  userId: number | null;
  name: string;
  isGuest: boolean;
  /** The connection holding this seat (on whichever server holds its socket), or null while disconnected. */
  connId: string | null;
  connected: boolean;
  chars: number;
  wpm: number;
  finished: boolean;
  place: number | null;
  accuracy: number | null;
  /** When a disconnected seat is removed (DISCONNECT_GRACE_MS after the drop). Null while connected. */
  graceUntil: number | null;
}

/** A room as stored. Everything in it is plain data, so it round-trips through JSON. */
export interface Room {
  id: string;
  language: Language;
  status: RoomStatus;
  hostId: string | null;
  text: string;
  source: string;
  startsAt: number | null;
  nextPlace: number;
  players: Player[];
  createdAt: number;
  lastActivity: number;
  /** Set by the first join. A room that never gets one expires after UNJOINED_ROOM_TTL_MS. */
  hasJoined: boolean;
  /** The client IP that created the room, for the per-IP cap. Undefined for creates without one. */
  ownerIp: string | undefined;
}

/** What the servers tell each other. Each server then acts on its own sockets. */
export type RaceEvent =
  | { type: 'changed'; roomId: string }
  | { type: 'closed'; roomId: string; reason: 'expired' | 'empty' | 'moderator' };

export type RaceEventHandler = (event: RaceEvent) => void;

/**
 * Where race rooms live. The in-memory store serves one server. The Redis store lets every server see the
 * same rooms, so a player can join a room created on another server.
 */
export interface RoomStore {
  readonly shared: boolean;
  get(id: string): Promise<Room | null>;
  /** Stores a new room. Returns false when the id is already taken. */
  insert(room: Room): Promise<boolean>;
  save(room: Room): Promise<void>;
  /** Removes a room and everything that points at it. */
  delete(room: Room): Promise<void>;
  /** Removes an id whose document is gone (cleanup). */
  forget(id: string): Promise<void>;
  ids(): Promise<string[]>;
  count(): Promise<number>;
  countForIp(ip: string): Promise<number>;
  /** Runs fn while holding the room's lock, so only one server mutates a room at a time. */
  withLock<T>(id: string, fn: () => Promise<T>): Promise<T>;
  /** Sets when the room next needs attention (replacing any earlier time). */
  schedule(id: string, at: number): Promise<void>;
  /** Removes and returns the rooms due at or before now, at most limit of them. Each id is claimed once. */
  claimDue(now: number, limit: number): Promise<string[]>;
  publish(event: RaceEvent): Promise<void>;
  subscribe(handler: RaceEventHandler): Promise<void>;
  close(): Promise<void>;
}

export const ROOM_STORE = Symbol('ROOM_STORE');

const LOCK_TTL_MS = 5_000;
const LOCK_RETRY_MS = 15;
const LOCK_ATTEMPTS = 400;

/** Sleeps for ms. */
const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** One server. Every call resolves at once, and locks are queued in process. */
export class MemoryRoomStore implements RoomStore {
  readonly shared = false;
  private readonly docs = new Map<string, string>();
  private readonly due = new Map<string, number>();
  private readonly locks = new Map<string, Promise<void>>();
  private readonly handlers: RaceEventHandler[] = [];

  async get(id: string): Promise<Room | null> {
    const json = this.docs.get(id);
    return json === undefined ? null : (JSON.parse(json) as Room);
  }

  async insert(room: Room): Promise<boolean> {
    if (this.docs.has(room.id)) return false;
    this.docs.set(room.id, JSON.stringify(room));
    return true;
  }

  async save(room: Room): Promise<void> {
    this.docs.set(room.id, JSON.stringify(room));
  }

  async delete(room: Room): Promise<void> {
    this.docs.delete(room.id);
    this.due.delete(room.id);
  }

  async forget(id: string): Promise<void> {
    this.docs.delete(id);
    this.due.delete(id);
  }

  async ids(): Promise<string[]> {
    return [...this.docs.keys()];
  }

  async count(): Promise<number> {
    return this.docs.size;
  }

  async countForIp(ip: string): Promise<number> {
    let n = 0;
    for (const json of this.docs.values()) {
      if ((JSON.parse(json) as Room).ownerIp === ip) n++;
    }
    return n;
  }

  async withLock<T>(id: string, fn: () => Promise<T>): Promise<T> {
    const previous = this.locks.get(id) ?? Promise.resolve();
    let release!: () => void;
    const current = new Promise<void>((resolve) => (release = resolve));
    const tail = previous.then(() => current);
    this.locks.set(id, tail);
    await previous;
    try {
      return await fn();
    } finally {
      release();
      if (this.locks.get(id) === tail) this.locks.delete(id);
    }
  }

  async schedule(id: string, at: number): Promise<void> {
    this.due.set(id, at);
  }

  async claimDue(now: number, limit: number): Promise<string[]> {
    const ready = [...this.due.entries()]
      .filter(([, at]) => at <= now)
      .sort((a, b) => a[1] - b[1])
      .slice(0, limit)
      .map(([id]) => id);
    for (const id of ready) this.due.delete(id);
    return ready;
  }

  async publish(event: RaceEvent): Promise<void> {
    for (const handler of this.handlers) handler(event);
  }

  async subscribe(handler: RaceEventHandler): Promise<void> {
    this.handlers.push(handler);
  }

  async close(): Promise<void> {
    this.handlers.length = 0;
  }
}


/** Releases a lock only when the caller still holds it. */
const RELEASE_SCRIPT = `
if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) end
return 0
`;

/** Claims due rooms in one step, so two servers never take the same one. */
const CLAIM_SCRIPT = `
local ids = redis.call('ZRANGEBYSCORE', KEYS[1], '-inf', ARGV[1], 'LIMIT', 0, ARGV[2])
for _, id in ipairs(ids) do redis.call('ZREM', KEYS[1], id) end
return ids
`;

/** Rooms shared by every server, in Redis. Room documents are JSON; the due schedule is a sorted set. */
export class RedisRoomStore implements RoomStore {
  readonly shared = true;
  private subscriber: Redis | null = null;

  constructor(
    private readonly client: Redis,
    private readonly prefix = '',
  ) {}

  private get ROOMS(): string {
    return `${this.prefix}race:ids`;
  }
  private get DUE(): string {
    return `${this.prefix}race:due`;
  }
  private get CHANNEL(): string {
    return `${this.prefix}race:events`;
  }
  private doc(id: string): string { return `${this.prefix}race:room:${id}`; }
  private ipSet(ip: string): string { return `${this.prefix}race:ip:${ip}`; }
  private lockKey(id: string): string { return `${this.prefix}race:lock:${id}`; }

  async get(id: string): Promise<Room | null> {
    const json = await this.client.get(this.doc(id));
    return json === null ? null : (JSON.parse(json) as Room);
  }

  async insert(room: Room): Promise<boolean> {
    const set = await this.client.set(this.doc(room.id), JSON.stringify(room), 'NX');
    if (set !== 'OK') return false;
    const pipe = this.client.multi().sadd(this.ROOMS, room.id);
    if (room.ownerIp !== undefined) pipe.sadd(this.ipSet(room.ownerIp), room.id);
    await pipe.exec();
    return true;
  }

  async save(room: Room): Promise<void> {
    await this.client.set(this.doc(room.id), JSON.stringify(room));
  }

  async delete(room: Room): Promise<void> {
    const pipe = this.client.multi().del(this.doc(room.id)).srem(this.ROOMS, room.id).zrem(this.DUE, room.id);
    if (room.ownerIp !== undefined) pipe.srem(this.ipSet(room.ownerIp), room.id);
    await pipe.exec();
  }

  async forget(id: string): Promise<void> {
    await this.client.multi().del(this.doc(id)).srem(this.ROOMS, id).zrem(this.DUE, id).exec();
  }

  async ids(): Promise<string[]> {
    return this.client.smembers(this.ROOMS);
  }

  async count(): Promise<number> {
    return this.client.scard(this.ROOMS);
  }

  async countForIp(ip: string): Promise<number> {
    return this.client.scard(this.ipSet(ip));
  }

  async withLock<T>(id: string, fn: () => Promise<T>): Promise<T> {
    const key = this.lockKey(id);
    const token = randomBytes(12).toString('hex');
    let acquired = false;
    for (let attempt = 0; attempt < LOCK_ATTEMPTS && !acquired; attempt++) {
      acquired = (await this.client.set(key, token, 'PX', LOCK_TTL_MS, 'NX')) === 'OK';
      if (!acquired) await pause(LOCK_RETRY_MS);
    }
    if (!acquired) throw new Error(`race ${id} is busy`);
    try {
      return await fn();
    } finally {
      await this.client.eval(RELEASE_SCRIPT, 1, key, token);
    }
  }

  async schedule(id: string, at: number): Promise<void> {
    await this.client.zadd(this.DUE, at, id);
  }

  async claimDue(now: number, limit: number): Promise<string[]> {
    return (await this.client.eval(CLAIM_SCRIPT, 1, this.DUE, String(now), String(limit))) as string[];
  }

  async publish(event: RaceEvent): Promise<void> {
    await this.client.publish(this.CHANNEL, JSON.stringify(event));
  }

  async subscribe(handler: RaceEventHandler): Promise<void> {
    this.subscriber = this.client.duplicate();
    this.subscriber.on('message', (_channel: string, message: string) => {
      handler(JSON.parse(message) as RaceEvent);
    });
    await this.subscriber.subscribe(this.CHANNEL);
  }

  async close(): Promise<void> {
    if (this.subscriber) await this.subscriber.quit();
    this.subscriber = null;
  }
}
