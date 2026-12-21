import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { SeasonsService } from './seasons.service';

/** How often the timer runs one pass: once a minute. */
export const TICK_MS = 60_000;

/**
 * Runs the season pass (2.6) once a minute, inside the API process. The interval is unref'd so it never keeps
 * the process alive, and it is cleared on shutdown. A failing pass is logged and the next one still runs.
 * SEASON_TIMER=off turns it off; the e2e suite does this, and calls the pass itself with a chosen time.
 */
@Injectable()
export class SeasonTimer implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SeasonTimer.name);
  private handle: NodeJS.Timeout | undefined;

  constructor(private readonly seasons: SeasonsService) {}

  onModuleInit(): void {
    if (process.env.SEASON_TIMER === 'off') return;
    this.handle = setInterval(() => void this.pass(), TICK_MS);
    this.handle.unref();
  }

  onModuleDestroy(): void {
    if (this.handle) clearInterval(this.handle);
    this.handle = undefined;
  }

  private async pass(): Promise<void> {
    try {
      await this.seasons.tick(new Date());
    } catch (err) {
      this.logger.error(`Season pass failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
}
