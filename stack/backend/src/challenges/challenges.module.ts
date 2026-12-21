import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { SettingsModule } from '../settings/settings.module';
import { AdminChallengesController } from './admin-challenges.controller';
import { ChallengesController } from './challenges.controller';
import { ChallengesService } from './challenges.service';

/** Challenges (2.6): create, share, read and delete. Takes are recorded from the results route (see results). */
@Module({
  imports: [AuthModule, SettingsModule],
  controllers: [ChallengesController, AdminChallengesController],
  providers: [ChallengesService],
  exports: [ChallengesService],
})
export class ChallengesModule {}
