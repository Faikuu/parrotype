import { Body, Controller, ForbiddenException, Post, Req } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { getEnv } from '../config/env';
import type { Language } from '../common/domain';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { createRoomSchema } from './races.protocol';
import { clientIp } from './socket-limits';
import { RoomService } from './room.service';
import { SettingsService } from '../settings/settings.service';

const CREATE_THROTTLE = { default: { limit: 10, ttl: 60_000 } };

@Controller('races')
export class RacesController {
  constructor(
    private readonly rooms: RoomService,
    private readonly settings: SettingsService,
  ) {}

  /**
   * Creates a lobby. Auth is optional. Returns the room id; the client then opens the socket and joins.
   * A client IP may hold at most 20 open rooms (429 beyond that).
   */
  @Post()
  @Throttle(CREATE_THROTTLE)
  async create(
    @Body(new ZodValidationPipe(createRoomSchema)) body: { language: Language },
    @Req() req: Request,
  ): Promise<{ id: string }> {
    if (!(await this.settings.get('racesEnabled'))) throw new ForbiddenException('Races are closed');
    const ip = clientIp(req.headers, req.socket.remoteAddress, getEnv().trustProxy);
    // The player limit is fixed when the room is created; a later change applies to new rooms.
    const capacity = Number(await this.settings.get('maxRacePlayers'));
    return { id: await this.rooms.create(body.language, ip, capacity) };
  }
}
