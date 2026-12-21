import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { SettingsModule } from '../settings/settings.module';
import { ProgressController } from './progress.controller';
import { ProgressService } from './progress.service';

/** Monthly progress reports (2.6). */
@Module({
  imports: [AuthModule, SettingsModule],
  controllers: [ProgressController],
  providers: [ProgressService],
})
export class ReportsModule {}
