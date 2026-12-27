import { Controller, Get } from '@nestjs/common';
import { buildInfo, type BuildInfo } from './build-info';

/**
 * Build metadata for operators, e.g. to confirm which release each replica runs during a rolling deploy.
 * Values come from the environment at start: APP_VERSION and GIT_SHA. Unset values report "unknown".
 */
@Controller('version')
export class VersionController {
  @Get()
  version(): BuildInfo {
    return buildInfo();
  }
}
