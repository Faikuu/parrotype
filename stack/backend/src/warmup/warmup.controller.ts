import { Controller, Get, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard, type AuthUser } from '../auth/jwt-auth.guard';
import type { Streak } from './streak';
import { WarmupService } from './warmup.service';

@Controller('warmup')
export class WarmupController {
  constructor(private readonly warmup: WarmupService) {}

  /** The signed-in user's warm-up streak. Days are recorded by saved, verified warm-up tests. */
  @Get('streak')
  @UseGuards(JwtAuthGuard)
  streak(@CurrentUser() me: AuthUser): Promise<Streak> {
    return this.warmup.streak(me.id);
  }
}
