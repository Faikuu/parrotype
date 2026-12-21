import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { definitionFor, SETTINGS, type SettingDefinition } from './registry';

/** How long a read may be served from memory. A change is visible to every read within this time. */
export const SETTINGS_TTL_MS = 30_000;

export type SettingValue = boolean | number;
export type ValueCheck = { ok: true; value: SettingValue } | { ok: false; message: string };

/** Checks a value against its declared type and range. Pure: the admin API and the reads both use it. */
export function validateSettingValue(def: SettingDefinition, raw: unknown): ValueCheck {
  if (def.type === 'boolean') {
    return typeof raw === 'boolean'
      ? { ok: true, value: raw }
      : { ok: false, message: `${def.key} must be true or false` };
  }
  if (typeof raw !== 'number' || !Number.isInteger(raw) || raw < def.min || raw > def.max) {
    return { ok: false, message: `${def.key} must be a whole number between ${def.min} and ${def.max}` };
  }
  return { ok: true, value: raw };
}

export interface SettingView {
  key: string;
  label: string;
  type: 'boolean' | 'integer';
  description: string;
  default: SettingValue;
  value: SettingValue;
  isDefault: boolean;
  min?: number;
  max?: number;
}

/**
 * Reads and writes the system settings (2.6). Reads are cached for SETTINGS_TTL_MS per process; writes
 * validate first, store only values that differ from the default, and write their audit row in the same
 * transaction. A stored value that no longer validates falls back to the default, with a logged warning.
 */
@Injectable()
export class SettingsService {
  private readonly logger = new Logger(SettingsService.name);
  private readonly cache = new Map<string, { value: SettingValue; at: number }>();

  constructor(private readonly prisma: PrismaService) {}

  private definition(key: string): SettingDefinition {
    const def = definitionFor(key);
    if (!def) throw new BadRequestException(`Unknown setting: ${key}`);
    return def;
  }

  async get(key: string): Promise<SettingValue> {
    const def = this.definition(key);
    const hit = this.cache.get(key);
    if (hit && Date.now() - hit.at < SETTINGS_TTL_MS) return hit.value;
    const row = await this.prisma.systemSetting.findUnique({ where: { key }, select: { value: true } });
    const value = this.parseStored(def, row?.value);
    this.cache.set(key, { value, at: Date.now() });
    return value;
  }

  private parseStored(def: SettingDefinition, stored: string | undefined): SettingValue {
    if (stored === undefined) return def.default;
    try {
      const check = validateSettingValue(def, JSON.parse(stored));
      if (check.ok) return check.value;
      this.logger.warn(`Stored value for ${def.key} is invalid (${check.message}); using the default`);
    } catch {
      this.logger.warn(`Stored value for ${def.key} is not JSON; using the default`);
    }
    return def.default;
  }

  async all(): Promise<SettingView[]> {
    return Promise.all(SETTINGS.map((def) => this.view(def)));
  }

  async update(key: string, raw: unknown, admin: { id: number }): Promise<SettingView> {
    const def = this.definition(key);
    const check = validateSettingValue(def, raw);
    if (!check.ok) throw new BadRequestException(check.message);
    const value = check.value;
    await this.prisma.$transaction(async (tx) => {
      if (value === def.default) {
        await tx.systemSetting.deleteMany({ where: { key } });
      } else {
        const json = JSON.stringify(value);
        await tx.systemSetting.upsert({
          where: { key },
          create: { key, value: json, updatedBy: admin.id },
          update: { value: json, updatedBy: admin.id },
        });
      }
      await tx.adminAction.create({
        data: { adminId: admin.id, action: 'setting_update', target: `setting:${key}`, note: JSON.stringify({ value }) },
      });
    });
    this.cache.delete(key);
    return this.view(def);
  }

  async reset(key: string, admin: { id: number }): Promise<SettingView> {
    const def = this.definition(key);
    await this.prisma.$transaction(async (tx) => {
      await tx.systemSetting.deleteMany({ where: { key } });
      await tx.adminAction.create({
        data: { adminId: admin.id, action: 'setting_reset', target: `setting:${key}`, note: JSON.stringify({ default: def.default }) },
      });
    });
    this.cache.delete(key);
    return this.view(def);
  }

  private async view(def: SettingDefinition): Promise<SettingView> {
    const value = await this.get(def.key);
    const base = {
      key: def.key,
      label: def.label,
      type: def.type,
      description: def.description,
      default: def.default,
      value,
      isDefault: value === def.default,
    };
    return def.type === 'integer' ? { ...base, min: def.min, max: def.max } : base;
  }
}
