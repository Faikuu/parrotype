import { Module } from '@nestjs/common';
import { SettingsModule } from '../settings/settings.module';
import { SeasonTimer } from './season-timer';
import { SeasonsService } from './seasons.service';

/** Seasons (2.6). Controllers and the timer are added in the next tasks. */
@Module({
  imports: [SettingsModule],
  providers: [SeasonsService, SeasonTimer],
  exports: [SeasonsService],
})
export class SeasonsModule {}
