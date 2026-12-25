import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { UserEventsModule } from '../common/user-events.module';
import { RACE_OPTIONS, RACE_SOCKET_LIMITS, raceCountdownMs, raceSocketLimits } from './races.config';
import { RacesController } from './races.controller';
import { RacesGateway } from './races.gateway';
import { RoomService } from './room.service';
import { MemoryRoomStore, RedisRoomStore, ROOM_STORE, type RoomStore } from './room-store';
import { appKeyPrefix, REDIS } from '../redis/redis.module';
import type Redis from 'ioredis';

@Module({
  imports: [AuthModule, UserEventsModule],
  controllers: [RacesController],
  providers: [
    RoomService,
    RacesGateway,
    {
      provide: RACE_OPTIONS,
      useFactory: () => ({ clock: () => Date.now(), countdownMs: raceCountdownMs() }),
    },
    {
      // Shared through Redis when REDIS_URL is set, otherwise kept in this process.
      provide: ROOM_STORE,
      inject: [REDIS],
      useFactory: (redis: Redis | null): RoomStore =>
        redis ? new RedisRoomStore(redis, appKeyPrefix()) : new MemoryRoomStore(),
    },
    {
      provide: RACE_SOCKET_LIMITS,
      useFactory: () => raceSocketLimits(),
    },
  ],
  exports: [RoomService],
})
export class RacesModule {}
