import { Controller, Get, Query, Req, UnauthorizedException, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { OptionalJwtAuthGuard } from '../auth/optional-jwt-auth.guard';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { leaderboardQuerySchema, type LeaderboardQuery } from '../results/results.schemas';
import { LeaderboardService } from './leaderboard.service';
import { SettingsService } from '../settings/settings.service';

@Controller('leaderboard')
export class LeaderboardController {
  constructor(
    private readonly leaderboard: LeaderboardService,
    private readonly settings: SettingsService,
  ) {}

  /** `scope=following` needs a session; anonymous requests get 401. */
  @Get()
  @UseGuards(OptionalJwtAuthGuard)
  async top(@Query(new ZodValidationPipe(leaderboardQuerySchema)) query: LeaderboardQuery, @Req() req: Request) {
    if (query.scope === 'following' && !req.user) throw new UnauthorizedException('Sign in to see your friends');
    // Without an explicit verified parameter, the default comes from the setting (verified only unless an admin changed it).
    const explicit = typeof req.query.verified === 'string';
    if (!explicit && !(await this.settings.get('leaderboardDefaultVerifiedOnly'))) {
      return this.leaderboard.top({ ...query, verified: false }, req.user?.id);
    }
    return this.leaderboard.top(query, req.user?.id);
  }
}
