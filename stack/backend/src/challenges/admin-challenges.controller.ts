import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import { pageQuerySchema, type Page } from '../common/pagination';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { RequirePermissions } from '../permissions/permissions.decorator';
import { PermissionsGuard } from '../permissions/permissions.guard';
import { ChallengesService, type AdminChallengeRow } from './challenges.service';

const listQuery = pageQuerySchema.extend({ q: z.string().max(80).optional() });

/** The challenge list for moderation (challenges.manage). Deleting one is on the public route (creator or moderator). */
@Controller('admin/challenges')
@UseGuards(PermissionsGuard)
export class AdminChallengesController {
  constructor(private readonly challenges: ChallengesService) {}

  @Get()
  @RequirePermissions('challenges.manage')
  list(@Query(new ZodValidationPipe(listQuery)) query: z.infer<typeof listQuery>): Promise<Page<AdminChallengeRow>> {
    return this.challenges.listAdmin(query);
  }
}
