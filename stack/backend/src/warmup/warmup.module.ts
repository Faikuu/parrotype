import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { WarmupController } from './warmup.controller';
import { WarmupService } from './warmup.service';

/** Warm-up streaks (2.6). Days are recorded from the results route when a warm-up is verified. */
@Module({
  imports: [AuthModule],
  controllers: [WarmupController],
  providers: [WarmupService],
  exports: [WarmupService],
})
export class WarmupModule {}
