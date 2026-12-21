import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import { CurrentUser } from '../auth/current-user.decorator';
import { JwtAuthGuard, type AuthUser } from '../auth/jwt-auth.guard';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import type { ProgressReport } from './progress';
import { ProgressService } from './progress.service';

const query = z.object({ month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'month must look like 2027-01') });

@Controller('reports')
export class ProgressController {
  constructor(private readonly progress: ProgressService) {}

  /** The signed-in user's report for one month (YYYY-MM, UTC). */
  @Get('progress')
  @UseGuards(JwtAuthGuard)
  report(
    @CurrentUser() me: AuthUser,
    @Query(new ZodValidationPipe(query)) params: z.infer<typeof query>,
  ): Promise<ProgressReport> {
    return this.progress.month(me.id, params.month);
  }
}
