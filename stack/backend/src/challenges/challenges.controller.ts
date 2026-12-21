import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard, type AuthUser } from '../auth/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../auth/optional-jwt-auth.guard';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { ChallengesService, type ChallengeCreated, type ChallengeTakerRow, type ChallengeView } from './challenges.service';
import { challengeCreateSchema, type ChallengeCreateInput } from './challenge.schemas';

@Controller('challenges')
export class ChallengesController {
  constructor(private readonly challenges: ChallengesService) {}

  /** Signed-in users only: a challenge names its creator. The server builds the text. */
  @Post()
  @UseGuards(JwtAuthGuard)
  create(
    @CurrentUser() me: AuthUser,
    @Body(new ZodValidationPipe(challengeCreateSchema)) body: ChallengeCreateInput,
  ): Promise<ChallengeCreated> {
    return this.challenges.create(body, me);
  }

  /** Anyone with the link can read the challenge. Taking it needs a signed-in test (see the results route). */
  @Get(':slug')
  @UseGuards(OptionalJwtAuthGuard)
  view(@Param('slug') slug: string, @Req() req: Request): Promise<ChallengeView> {
    return this.challenges.view(slug, req.user);
  }

  /** The verified takers, best first. Hidden with the challenge (a banned creator's takers are not listed). */
  @Get(':slug/takers')
  @UseGuards(OptionalJwtAuthGuard)
  takers(@Param('slug') slug: string, @Req() req: Request): Promise<ChallengeTakerRow[]> {
    return this.challenges.takers(slug, req.user);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard)
  remove(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number): Promise<{ ok: true }> {
    return this.challenges.remove(id, me);
  }
}
