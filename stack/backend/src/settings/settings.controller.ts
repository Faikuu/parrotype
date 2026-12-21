import { Body, Controller, Get, HttpCode, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import { CurrentUser } from '../auth/current-user.decorator';
import type { AuthUser } from '../auth/jwt-auth.guard';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { RequirePermissions } from '../permissions/permissions.decorator';
import { PermissionsGuard } from '../permissions/permissions.guard';
import { SettingsService, type SettingView } from './settings.service';

const updateSchema = z.object({ value: z.union([z.boolean(), z.number(), z.string()]) });

/** The admin panel's system settings table (2.6). Every route needs settings.manage. */
@Controller('admin/settings')
@UseGuards(PermissionsGuard)
export class SettingsController {
  constructor(private readonly settings: SettingsService) {}

  @Get()
  @RequirePermissions('settings.manage')
  list(): Promise<SettingView[]> {
    return this.settings.all();
  }

  @Patch(':key')
  @RequirePermissions('settings.manage')
  update(
    @CurrentUser() me: AuthUser,
    @Param('key') key: string,
    @Body(new ZodValidationPipe(updateSchema)) body: z.infer<typeof updateSchema>,
  ): Promise<SettingView> {
    return this.settings.update(key, body.value, { id: me.id });
  }

  @Post(':key/reset')
  @HttpCode(200)
  @RequirePermissions('settings.manage')
  reset(@CurrentUser() me: AuthUser, @Param('key') key: string): Promise<SettingView> {
    return this.settings.reset(key, { id: me.id });
  }
}
