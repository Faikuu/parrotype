import { Module } from '@nestjs/common';
import { AnnouncementsController } from './announcements.controller';
import { SettingsModule } from '../settings/settings.module';
import { AnnouncementsService } from './announcements.service';

@Module({
  imports: [SettingsModule],
  controllers: [AnnouncementsController],
  providers: [AnnouncementsService],
  exports: [AnnouncementsService],
})
export class AnnouncementsModule {}
