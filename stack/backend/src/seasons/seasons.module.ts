import { Module } from '@nestjs/common';
import { SettingsModule } from '../settings/settings.module';
import { AdminSeasonsController } from './admin-seasons.controller';
import { SeasonTimer } from './season-timer';
import { SeasonsController } from './seasons.controller';
import { SeasonsService } from './seasons.service';

/** Seasons (2.6). Controllers and the timer are added in the next tasks. */
@Module({
  imports: [SettingsModule],
  controllers: [SeasonsController, AdminSeasonsController],
  providers: [SeasonsService, SeasonTimer],
  exports: [SeasonsService],
})
export class SeasonsModule {}
