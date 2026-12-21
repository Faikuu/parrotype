import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { ResultEvents, type ChallengeTakenEvent } from '../results/result-events';
import { NotificationsService } from './notifications.service';

/** Tells a challenge's creator when someone new takes it (2.6). A failed notification never fails the take. */
@Injectable()
export class ChallengeTakenNotifier implements OnModuleInit {
  private readonly logger = new Logger(ChallengeTakenNotifier.name);

  constructor(
    private readonly results: ResultEvents,
    private readonly notifications: NotificationsService,
  ) {}

  onModuleInit(): void {
    this.results.on('taken', (event: ChallengeTakenEvent) => {
      this.notifications
        .create([{ userId: event.creatorId, kind: 'challenge_taken', data: { by: event.takerName } }])
        .catch((err: unknown) => {
          this.logger.error(`challenge_taken for challenge ${event.challengeId} failed: ${err instanceof Error ? err.message : String(err)}`);
        });
    });
  }
}
