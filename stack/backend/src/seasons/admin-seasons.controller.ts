import { Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator';
import type { AuthUser } from '../auth/jwt-auth.guard';
import type { Page, PageQuery } from '../common/pagination';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { RequirePermissions } from '../permissions/permissions.decorator';
import { PermissionsGuard } from '../permissions/permissions.guard';
import {
  seasonCreateSchema,
  seasonListQuerySchema,
  seasonUpdateSchema,
  type SeasonCreateInput,
  type SeasonUpdateInput,
} from './season.schemas';
import { SeasonsService, type SeasonDto } from './seasons.service';

/** The admin season lifecycle (2.6). Every route needs seasons.manage. */
@Controller('admin/seasons')
@UseGuards(PermissionsGuard)
export class AdminSeasonsController {
  constructor(private readonly seasons: SeasonsService) {}

  @Get()
  @RequirePermissions('seasons.manage')
  list(@Query(new ZodValidationPipe(seasonListQuerySchema)) query: PageQuery): Promise<Page<SeasonDto>> {
    return this.seasons.listAdmin(query);
  }

  @Post()
  @RequirePermissions('seasons.manage')
  create(
    @CurrentUser() me: AuthUser,
    @Body(new ZodValidationPipe(seasonCreateSchema)) body: SeasonCreateInput,
  ): Promise<SeasonDto> {
    return this.seasons.create({ ...body, endsAt: body.endsAt ?? null }, me);
  }

  @Patch(':id')
  @RequirePermissions('seasons.manage')
  update(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body(new ZodValidationPipe(seasonUpdateSchema)) body: SeasonUpdateInput,
  ): Promise<SeasonDto> {
    return this.seasons.update(id, body, me);
  }

  @Post(':id/start')
  @HttpCode(200)
  @RequirePermissions('seasons.manage')
  start(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number): Promise<SeasonDto> {
    return this.seasons.start(id, me, true);
  }

  @Post(':id/end')
  @HttpCode(200)
  @RequirePermissions('seasons.manage')
  end(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number): Promise<SeasonDto> {
    return this.seasons.end(id, me);
  }

  @Delete(':id')
  @HttpCode(200)
  @RequirePermissions('seasons.manage')
  remove(@CurrentUser() me: AuthUser, @Param('id', ParseIntPipe) id: number): Promise<{ ok: true }> {
    return this.seasons.delete(id, me);
  }
}
