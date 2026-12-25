import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import { randomBytes, randomInt } from 'node:crypto';
import { EventEmitter } from 'node:events';
import type { Language } from '../common/domain';
import { PrismaService } from '../prisma/prisma.service';
import { RACE_OPTIONS, type RaceOptions } from './races.config';
import { clampPercent, liveWpm, maxCharsAt, wpmFor } from './race-rules';
import {
  DISCONNECT_GRACE_MS,
  GUEST_NAME_REGEX,
  MAX_PLAYERS,
  MAX_QUOTE_LENGTH,
  MAX_ROOMS,
  MAX_ROOMS_PER_IP,
  MAX_WPM,
  RACE_LIMIT_MS,
  RaceError,
  ROOM_ID_ALPHABET,
  ROOM_ID_LENGTH,
  ROOM_IDLE_TTL_MS,
  UNJOINED_ROOM_TTL_MS,
  type PlayerView,
  type RoomStatus,
  type RoomView,
} from './races.protocol';
import { ROOM_STORE, type Player, type RaceEvent, type Room, type RoomStore } from './room-store';

export type { Player, Room } from './room-store';

/** The signed-in user behind a connection (the shape readSessionUser returns). */
export interface RaceUser {
  id: number;
  name: string;
}

export interface JoinIdentity {
  user: RaceUser | null;
  guestName?: string;
}

/** What a join returns: the seat and the token that reclaims it. The token goes only to the connection that joined. */
export interface JoinResult {
  playerId: string;
  token: string;
}

/** Why a room was removed. 'moderator' is an admin's close (closeRoom). */
export type RoomCloseReason = 'expired' | 'empty' | 'moderator';

/** Emitted on this server whenever a room is removed. connIds lists this server's connections still seated in it. */
export interface RoomClosedEvent {
  roomId: string;
  connIds: string[];
  reason: RoomCloseReason;
}

/** One live room for the admin panel. Names only: no seat tokens, no seat or user ids. */
export interface RoomSummary {
  id: string;
  language: Language;
  status: RoomStatus;
  players: Array<{ name: string; isGuest: boolean; connected: boolean; progress: number }>;
  createdAt: string;
  lastActivity: string;
}

/** A connection on this server and the seat it holds. Sockets are local, so this map is too. */
interface Membership {
  roomId: string;
  playerId: string;
}

/** How often this server looks for rooms that are due (a countdown end, a time limit, a grace expiry, an expiry). */
const DUE_TICK_MS = 250;
/** Rooms claimed per tick. */
const DUE_BATCH = 100;

/**
 * Race rooms. Owns the rules: joining, hosts, progress, finishing, places, the countdown and the time limit.
 * Rooms live in the RoomStore, so several servers can share them. Each server keeps its own sockets
 * (memberships) and acts on them when another server announces a change. The gateway passes connection
 * ids in and listens for the events below.
 *
 * Events (this server only):
 * - 'changed' (roomId): the room's state changed. The gateway broadcasts it (throttled).
 * - 'closed' (RoomClosedEvent): a room was removed. connIds are this server's seated connections.
 */
@Injectable()
export class RoomService extends EventEmitter implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RoomService.name);
  private readonly memberships = new Map<string, Membership>();
  private ticker: NodeJS.Timeout | null = null;
  private ticking = false;

  constructor(
    private readonly prisma: PrismaService,
    @Inject(RACE_OPTIONS) private readonly options: RaceOptions,
    @Inject(ROOM_STORE) private readonly store: RoomStore,
  ) {
    super();
  }

  async onModuleInit(): Promise<void> {
    await this.store.subscribe((event) => this.onEvent(event));
    this.ticker = setInterval(() => void this.tick(), DUE_TICK_MS);
    this.ticker.unref();
  }

  async onModuleDestroy(): Promise<void> {
    if (this.ticker) clearInterval(this.ticker);
    this.ticker = null;
    await this.store.close();
    this.memberships.clear();
  }

  /**
   * Creates a lobby with a random quote in the language. Returns the room id. With an ownerIp,
   * the IP may hold at most MAX_ROOMS_PER_IP open rooms at once.
   */
  async create(language: Language, ownerIp?: string): Promise<string> {
    await this.assertRoomAllowed(ownerIp);
    const quote = await this.pickQuote(language);
    if ((await this.store.count()) >= MAX_ROOMS) await this.sweep();
    await this.assertRoomAllowed(ownerIp);
    if ((await this.store.count()) >= MAX_ROOMS) {
      throw new ServiceUnavailableException('Too many races are running. Try again in a few minutes.');
    }
    const now = this.now();
    for (;;) {
      const room: Room = {
        id: this.newRoomId(),
        language,
        status: 'lobby',
        hostId: null,
        text: quote.text,
        source: quote.source,
        startsAt: null,
        nextPlace: 1,
        players: [],
        createdAt: now,
        lastActivity: now,
        hasJoined: false,
        ownerIp,
      };
      if (await this.store.insert(room)) {
        await this.store.schedule(room.id, nextDeadline(room));
        return room.id;
      }
    }
  }

  /**
   * Adds the connection to a room. A seat is reclaimed, and doesn't count toward the limit, when
   * the join carries the seat's token (any player), or when a signed-in user already holds a seat
   * (from another tab, or after a dropped connection). Reclaiming keeps the progress. A new player
   * can join only while the race is in the lobby or finished.
   */
  async join(roomId: string, connId: string, who: JoinIdentity, token?: string): Promise<JoinResult> {
    const current = this.memberships.get(connId);
    if (current && current.roomId !== roomId) await this.leave(connId);

    return this.act(roomId, 'Race not found', (room, now) => {
      const mine = this.memberships.get(connId);
      if (mine && mine.roomId === roomId) {
        const own = room.players.find((p) => p.id === mine.playerId && p.connId === connId);
        if (own) return { playerId: own.id, token: own.token };
      }

      const seat =
        (token !== undefined ? room.players.find((p) => p.token === token) : undefined) ??
        (who.user ? room.players.find((p) => p.userId === who.user?.id) : undefined);
      if (seat) return this.reclaim(room, seat, connId, now);

      if (room.status === 'countdown' || room.status === 'racing') {
        throw new RaceError('This race has already started');
      }
      if (room.players.length >= MAX_PLAYERS) throw new RaceError('This race is full');

      let name: string;
      let isGuest: boolean;
      if (who.user) {
        name = who.user.name;
        isGuest = false;
      } else {
        const nick = (who.guestName ?? '').trim();
        if (!GUEST_NAME_REGEX.test(nick)) {
          throw new RaceError('Pick a nickname of 2 to 20 letters, digits, underscores or spaces');
        }
        name = `guest ${nick}`;
        isGuest = true;
      }

      const player: Player = {
        id: randomBytes(8).toString('hex'),
        token: randomBytes(16).toString('hex'),
        userId: who.user?.id ?? null,
        name,
        isGuest,
        connId,
        connected: true,
        chars: 0,
        wpm: 0,
        finished: false,
        place: null,
        accuracy: null,
        graceUntil: null,
      };
      room.players.push(player);
      room.hostId ??= player.id;
      room.hasJoined = true;
      this.memberships.set(connId, { roomId, playerId: player.id });
      this.touch(room, now);
      return { playerId: player.id, token: player.token };
    });
  }

  /** The connection leaves its room. The room is removed when nobody is left in it. */
  async leave(connId: string): Promise<void> {
    const m = this.memberships.get(connId);
    if (!m) return;
    this.memberships.delete(connId);
    await this.tryAct(m.roomId, (room) => {
      const seat = room.players.find((p) => p.id === m.playerId && p.connId === connId);
      if (seat) this.removePlayer(room, seat);
    });
  }

  /**
   * The socket closed. In a lobby or after a finish the seat is released. During a countdown or a
   * race the seat stays (disconnected) so the player can reconnect and keep their progress. It is
   * removed if they haven't come back within DISCONNECT_GRACE_MS.
   */
  async disconnect(connId: string): Promise<void> {
    const m = this.memberships.get(connId);
    if (!m) return;
    this.memberships.delete(connId);
    await this.tryAct(m.roomId, (room, now) => {
      const seat = room.players.find((p) => p.id === m.playerId && p.connId === connId);
      if (!seat) return;
      seat.connId = null;
      seat.connected = false;
      if (room.status === 'lobby' || room.status === 'finished') {
        this.removePlayer(room, seat);
        return;
      }
      seat.graceUntil = now + DISCONNECT_GRACE_MS;
      this.checkFinish(room);
      this.touch(room, now);
    });
  }

  /** Host only. Starts the countdown. A finished room restarts with a new quote. */
  async start(connId: string): Promise<void> {
    const m = this.memberships.get(connId);
    if (!m) throw new RaceError('Join a race first');
    // A finished room needs a new quote. It is picked before the lock, so the lock is held only briefly.
    const probe = await this.store.get(m.roomId);
    const quote = probe?.status === 'finished' ? await this.pickQuote(probe.language) : null;

    await this.act(m.roomId, 'Race not found', (room, now) => {
      const player = room.players.find((p) => p.id === m.playerId && p.connId === connId);
      if (!player) throw new RaceError('Join a race first');
      if (room.hostId !== player.id) throw new RaceError('Only the host can start the race');
      if (room.status !== 'lobby' && room.status !== 'finished') {
        throw new RaceError('The race is already running');
      }
      if (room.status === 'finished') {
        if (!quote) throw new RaceError('The race is already running');
        room.text = quote.text;
        room.source = quote.source;
      }

      this.dropDisconnected(room);
      room.status = 'countdown';
      room.startsAt = now + this.options.countdownMs;
      room.nextPlace = 1;
      for (const p of room.players) {
        p.chars = 0;
        p.wpm = 0;
        p.finished = false;
        p.place = null;
        p.accuracy = null;
      }
      this.touch(room, now);
    });
  }

  /**
   * Records the typed characters. Only moves forward, and is capped at what the server clock allows
   * for the time since the start (maxCharsAt). The live wpm is capped by that same pace. Both are
   * clamped, not rejected.
   */
  async progress(connId: string, chars: number, wpm: number): Promise<void> {
    const m = this.memberships.get(connId);
    if (!m) throw new RaceError('Join a race first');
    await this.act(m.roomId, 'Race not found', (room, now) => {
      const player = room.players.find((p) => p.id === m.playerId && p.connId === connId);
      if (!player) throw new RaceError('Join a race first');
      if (room.status !== 'racing' || player.finished || room.startsAt === null) return;
      const elapsed = now - room.startsAt;
      player.chars = Math.max(player.chars, Math.min(chars, room.text.length, maxCharsAt(elapsed)));
      player.wpm = liveWpm(wpm, player.chars, elapsed);
      this.touch(room, now);
    });
  }

  /**
   * Accepts a finish when every character is typed and the server-computed pace is at most MAX_WPM.
   * The duration and wpm are the server's own: now - startsAt, and (text length / 5) per minute.
   * The client's claimed wpm and durationMs are not read. The accuracy is clamped to 0-100 and kept.
   */
  async finish(connId: string, accuracy: number): Promise<void> {
    const m = this.memberships.get(connId);
    if (!m) throw new RaceError('Join a race first');
    await this.act(m.roomId, 'The race is not running', (room, now) => {
      const player = room.players.find((p) => p.id === m.playerId && p.connId === connId);
      if (!player) throw new RaceError('Join a race first');
      if (room.status !== 'racing' || room.startsAt === null) throw new RaceError('The race is not running');
      if (player.finished) throw new RaceError('You have already finished');
      if (player.chars !== room.text.length) {
        throw new RaceError('Finish rejected: not every character is typed');
      }
      const durationMs = now - room.startsAt;
      const wpm = wpmFor(room.text.length, durationMs);
      if (wpm > MAX_WPM) throw new RaceError('Finish rejected: too fast');

      player.finished = true;
      player.place = room.nextPlace++;
      player.wpm = wpm;
      player.accuracy = clampPercent(accuracy);
      player.chars = room.text.length;
      this.checkFinish(room);
      this.touch(room, now);
    });
  }

  /**
   * The current view of a room, with the clock-driven states applied (the stored room is not changed
   * here; the due schedule saves the transitions). Null when the room doesn't exist.
   */
  async view(roomId: string): Promise<RoomView | null> {
    const room = await this.store.get(roomId);
    if (!room) return null;
    const now = this.now();
    if (this.expired(room, now)) return null;
    this.settle(room, now);
    if (this.gone(room)) return null;
    return this.toView(room);
  }

  /** The connections on this server that hold a seat in the room, for the gateway to send to. */
  async memberConnIds(roomId: string): Promise<string[]> {
    const room = await this.store.get(roomId);
    if (!room) return [];
    const ids: string[] = [];
    for (const p of room.players) {
      if (p.connId && this.memberships.get(p.connId)?.roomId === roomId) ids.push(p.connId);
    }
    return ids;
  }

  /**
   * Handles every room that is due: a countdown end, a time limit, a grace expiry, or an unjoined or idle
   * expiry. Safe to call from tests; the ticker calls it on each tick.
   */
  async sweep(): Promise<void> {
    const ids = await this.store.claimDue(this.now(), DUE_BATCH);
    for (const id of ids) {
      try {
        await this.processDue(id);
      } catch (err) {
        this.logger.warn(`race ${id}: ${(err as Error).message}`);
      }
    }
  }

  async roomCount(): Promise<number> {
    return this.store.count();
  }

  /** Seats across all rooms, connected or waiting for a reconnect. */
  async playerCount(): Promise<number> {
    let count = 0;
    for (const room of await this.loadAll()) count += room.players.length;
    return count;
  }

  /**
   * Closes a room for a moderator: its connected members get the error and their sockets are closed (the
   * gateway handles the 'closed' event). Returns false when there is no such room.
   */
  async closeRoom(roomId: string, reason: 'moderator'): Promise<boolean> {
    return this.store.withLock(roomId, async () => {
      const room = await this.store.get(roomId);
      if (!room) return false;
      await this.remove(room, reason);
      return true;
    });
  }

  /** Every live room, newest first, for the admin panel. Progress is the seat's share of the text. */
  async list(): Promise<RoomSummary[]> {
    const rooms = (await this.loadAll()).sort((a, b) => b.createdAt - a.createdAt);
    return rooms.map((room) => {
      const length = room.text.length;
      return {
        id: room.id,
        language: room.language,
        status: room.status,
        players: room.players.map((p) => ({
          name: p.name,
          isGuest: p.isGuest,
          connected: p.connected,
          progress: length > 0 ? p.chars / length : 0,
        })),
        createdAt: new Date(room.createdAt).toISOString(),
        lastActivity: new Date(room.lastActivity).toISOString(),
      };
    });
  }

  private now(): number {
    return this.options.clock();
  }

  /** The live rooms, with the clock-driven states applied to each copy. Expired and empty rooms are left out. */
  private async loadAll(): Promise<Room[]> {
    const now = this.now();
    const rooms: Room[] = [];
    for (const id of await this.store.ids()) {
      const room = await this.store.get(id);
      if (!room || this.expired(room, now)) continue;
      this.settle(room, now);
      if (!this.gone(room)) rooms.push(room);
    }
    return rooms;
  }

  private async assertRoomAllowed(ownerIp: string | undefined): Promise<void> {
    if (ownerIp !== undefined && (await this.store.countForIp(ownerIp)) >= MAX_ROOMS_PER_IP) {
      throw new HttpException('You have too many open races', HttpStatus.TOO_MANY_REQUESTS);
    }
  }

  /**
   * Runs fn on the room under its lock, then saves it and announces any change. Throws
   * `missing` when the room is gone or has expired. Expired rooms are removed here.
   */
  private async act<T>(roomId: string, missing: string, fn: (room: Room, now: number) => T): Promise<T> {
    return this.store.withLock(roomId, async () => {
      const room = await this.store.get(roomId);
      if (!room) throw new RaceError(missing);
      const now = this.now();
      if (this.expired(room, now)) {
        await this.remove(room, 'expired');
        throw new RaceError(missing);
      }
      const before = JSON.stringify(room);
      this.settle(room, now);
      const result = fn(room, now);
      await this.finalize(room, before);
      return result;
    });
  }

  /** Like act, but a missing or expired room is not an error (for leave, disconnect and similar). */
  private async tryAct(roomId: string, fn: (room: Room, now: number) => void): Promise<void> {
    try {
      await this.act(roomId, 'gone', fn);
    } catch (err) {
      if (!(err instanceof RaceError) || err.message !== 'gone') throw err;
    }
  }

  /** Processes one due room (from the ticker): applies the transitions and expiries, then saves it. */
  private async processDue(roomId: string): Promise<void> {
    await this.store.withLock(roomId, async () => {
      const room = await this.store.get(roomId);
      if (!room) {
        await this.store.forget(roomId);
        return;
      }
      const now = this.now();
      if (this.expired(room, now)) {
        await this.remove(room, 'expired');
        return;
      }
      const before = JSON.stringify(room);
      this.settle(room, now);
      await this.finalize(room, before);
    });
  }

  /** Saves the room, reschedules it, and announces a change. An empty room is removed. */
  private async finalize(room: Room, before: string): Promise<void> {
    if (room.players.length === 0) {
      await this.remove(room, 'empty');
      return;
    }
    if (!room.players.some((p) => p.id === room.hostId)) room.hostId = room.players[0].id;
    this.checkFinish(room);
    if (room.players.length === 0) {
      await this.remove(room, 'empty');
      return;
    }
    await this.store.save(room);
    await this.store.schedule(room.id, nextDeadline(room));
    if (JSON.stringify(room) !== before) {
      await this.store.publish({ type: 'changed', roomId: room.id });
    }
  }

  /** Removes a room and tells every server. */
  private async remove(room: Room, reason: RoomCloseReason): Promise<void> {
    await this.store.delete(room);
    await this.store.publish({ type: 'closed', roomId: room.id, reason });
  }

  /** A race that has started or finished and has no seats left. It is removed when it is next saved. */
  private gone(room: Room): boolean {
    return room.status !== 'lobby' && room.players.length === 0;
  }

  /** A room that never got a joined player, or that has been idle too long, has expired. */
  private expired(room: Room, now: number): boolean {
    if (!room.hasJoined && now - room.createdAt > UNJOINED_ROOM_TTL_MS) return true;
    return now - room.lastActivity > ROOM_IDLE_TTL_MS;
  }

  /** Applies the clock-driven transitions: countdown to racing, racing to finished, and expired grace seats. */
  private settle(room: Room, now: number): void {
    if (room.status === 'countdown' && room.startsAt !== null && now >= room.startsAt) {
      room.status = 'racing';
    }
    if (room.status === 'racing' && room.startsAt !== null && now >= room.startsAt + RACE_LIMIT_MS) {
      this.finishRace(room);
    }
    for (const seat of [...room.players]) {
      if (!seat.connected && seat.graceUntil !== null && now >= seat.graceUntil) this.removePlayer(room, seat);
    }
  }

  /** Takes a seat back: the connection replaces the old one and the progress stays. */
  private reclaim(room: Room, seat: Player, connId: string, now: number): JoinResult {
    if (seat.connId && seat.connId !== connId) this.memberships.delete(seat.connId);
    seat.connId = connId;
    seat.connected = true;
    seat.graceUntil = null;
    this.memberships.set(connId, { roomId: room.id, playerId: seat.id });
    room.hasJoined = true;
    this.touch(room, now);
    return { playerId: seat.id, token: seat.token };
  }

  /** The race ends when every connected player has finished. Disconnected players don't hold it up. */
  private checkFinish(room: Room): void {
    if (room.status !== 'racing') return;
    const connected = room.players.filter((p) => p.connected);
    if (connected.length > 0 && connected.every((p) => p.finished)) this.finishRace(room);
  }

  /** Ends the race and drops the players who are still disconnected. */
  private finishRace(room: Room): void {
    room.status = 'finished';
    this.dropDisconnected(room);
  }

  /** Removes every disconnected seat. The host moves on if the host was one of them. */
  private dropDisconnected(room: Room): void {
    if (room.players.every((p) => p.connected)) return;
    room.players = room.players.filter((p) => p.connected);
    if (!room.players.some((p) => p.id === room.hostId)) {
      room.hostId = room.players[0]?.id ?? null;
    }
  }

  /** Drops a seat from its room. */
  private removePlayer(room: Room, seat: Player): void {
    room.players = room.players.filter((p) => p.id !== seat.id);
    if (!room.players.some((p) => p.id === room.hostId)) room.hostId = room.players[0]?.id ?? null;
  }

  private touch(room: Room, now: number): void {
    room.lastActivity = now;
  }

  /** Announcements from any server. Only this server's connections are told, and its memberships dropped. */
  private onEvent(event: RaceEvent): void {
    if (event.type === 'changed') {
      this.emit('changed', event.roomId);
      return;
    }
    const connIds: string[] = [];
    for (const [connId, m] of [...this.memberships.entries()]) {
      if (m.roomId !== event.roomId) continue;
      connIds.push(connId);
      this.memberships.delete(connId);
    }
    const closed: RoomClosedEvent = { roomId: event.roomId, connIds, reason: event.reason };
    this.emit('closed', closed);
  }

  private async tick(): Promise<void> {
    if (this.ticking) return;
    this.ticking = true;
    try {
      await this.sweep();
    } catch (err) {
      this.logger.warn(`race sweep failed: ${(err as Error).message}`);
    } finally {
      this.ticking = false;
    }
  }

  /** The public view. Seat tokens are left out: they are sent only to the connection that took the seat. */
  private toView(room: Room): RoomView {
    const length = room.text.length;
    const players: PlayerView[] = room.players.map((p) => ({
      id: p.id,
      name: p.name,
      isGuest: p.isGuest,
      progress: length > 0 ? p.chars / length : 0,
      wpm: p.wpm,
      finished: p.finished,
      place: p.place,
      accuracy: p.accuracy,
      connected: p.connected,
    }));
    const hidden = room.status === 'lobby';
    return {
      id: room.id,
      language: room.language,
      status: room.status,
      hostId: room.hostId ?? '',
      text: hidden ? null : room.text,
      source: hidden ? null : room.source,
      startsAt: room.startsAt,
      players,
    };
  }

  private async pickQuote(language: Language): Promise<{ text: string; source: string }> {
    const where = { language, length: { lte: MAX_QUOTE_LENGTH } };
    const total = await this.prisma.quote.count({ where });
    const none = 'No quotes are available in this language';
    if (total === 0) throw new BadRequestException(none);
    const quote = await this.prisma.quote.findFirst({
      where,
      orderBy: { id: 'asc' },
      skip: randomInt(total),
      select: { text: true, source: true },
    });
    if (!quote) throw new BadRequestException(none);
    return quote;
  }

  private newRoomId(): string {
    let id = '';
    for (let i = 0; i < ROOM_ID_LENGTH; i++) {
      id += ROOM_ID_ALPHABET[randomInt(ROOM_ID_ALPHABET.length)];
    }
    return id;
  }
}

/** When a room next needs attention: the countdown end, the time limit, a grace expiry, or an expiry. */
function nextDeadline(room: Room): number {
  const at: number[] = [room.lastActivity + ROOM_IDLE_TTL_MS];
  if (room.status === 'countdown' && room.startsAt !== null) at.push(room.startsAt);
  if (room.status === 'racing' && room.startsAt !== null) at.push(room.startsAt + RACE_LIMIT_MS);
  if (!room.hasJoined) at.push(room.createdAt + UNJOINED_ROOM_TTL_MS);
  for (const p of room.players) if (!p.connected && p.graceUntil !== null) at.push(p.graceUntil);
  return Math.min(...at);
}
