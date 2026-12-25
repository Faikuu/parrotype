import { Controller, Get } from '@nestjs/common';

/**
 * Build metadata for operators, e.g. to confirm which release each replica runs during a rolling deploy.
 * Values come from the environment at start: APP_VERSION and GIT_SHA. Unset values report "unknown".
 */
@Controller('version')
export class VersionController {
  @Get()
  version(): { version: string; commit: string } {
    return {
      version: process.env.APP_VERSION?.trim() || 'unknown',
      commit: process.env.GIT_SHA?.trim() || 'unknown',
    };
  }
}
