import { Module } from '@nestjs/common';
import { SeasonsService } from './seasons.service';

/** Seasons (2.6). Controllers and the timer are added in the next tasks. */
@Module({
  providers: [SeasonsService],
  exports: [SeasonsService],
})
export class SeasonsModule {}
