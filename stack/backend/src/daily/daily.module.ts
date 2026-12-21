import { Module } from '@nestjs/common';
import { LeaderboardModule } from '../leaderboard/leaderboard.module';
import { SettingsModule } from '../settings/settings.module';
import { DailyController } from './daily.controller';

@Module({
  imports: [LeaderboardModule, SettingsModule],
  controllers: [DailyController],
})
export class DailyModule {}
