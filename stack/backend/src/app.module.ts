import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import type Redis from 'ioredis';
import { AdminModule } from './admin/admin.module';
import { AnnouncementsModule } from './announcements/announcements.module';
import { AuthModule } from './auth/auth.module';
import { DailyModule } from './daily/daily.module';
import { EventsModule } from './events/events.module';
import { HealthController } from './health/health.controller';
import { VersionController } from './version/version.controller';
import { LeaderboardModule } from './leaderboard/leaderboard.module';
import { NotificationsModule } from './notifications/notifications.module';
import { PermissionsModule } from './permissions/permissions.module';
import { appKeyPrefix, REDIS, RedisModule } from './redis/redis.module';
import { RedisThrottlerStorage } from './redis/redis-throttler.storage';
import { PrismaModule } from './prisma/prisma.module';
import { RacesModule } from './races/races.module';
import { QuotesModule } from './quotes/quotes.module';
import { ResultsModule } from './results/results.module';
import { UsersModule } from './users/users.module';

@Module({
  imports: [
    ThrottlerModule.forRootAsync({
      imports: [RedisModule],
      inject: [REDIS],
      useFactory: (redis: Redis | null) => ({
        throttlers: [{ name: 'default', ttl: 60_000, limit: 100 }],
        // With REDIS_URL, every server shares one count per client. Without it, counts stay per process.
        storage: redis ? new RedisThrottlerStorage(redis, appKeyPrefix()) : undefined,
      }),
    }),
    RedisModule,
    PrismaModule,
    PermissionsModule,
    AuthModule,
    ResultsModule,
    QuotesModule,
    LeaderboardModule,
    DailyModule,
    UsersModule,
    AdminModule,
    RacesModule,
    NotificationsModule,
    AnnouncementsModule,
    EventsModule,
  ],
  controllers: [HealthController, VersionController],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
