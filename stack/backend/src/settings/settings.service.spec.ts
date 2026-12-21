import { BadRequestException } from '@nestjs/common';
import type { PrismaService } from '../prisma/prisma.service';
import { SettingsService, validateSettingValue } from './settings.service';
import { definitionFor } from './registry';

const bool = definitionFor('registrationOpen')!;
const int = definitionFor('maxRacePlayers')!;

describe('validateSettingValue', () => {
  it('accepts only booleans for a boolean setting', () => {
    expect(validateSettingValue(bool, false)).toEqual({ ok: true, value: false });
    expect(validateSettingValue(bool, 'yes')).toMatchObject({ ok: false });
    expect(validateSettingValue(bool, 1)).toMatchObject({ ok: false });
  });

  it('accepts integers inside the range and refuses others with the key and the range in the message', () => {
    expect(validateSettingValue(int, 2)).toEqual({ ok: true, value: 2 });
    expect(validateSettingValue(int, 8)).toEqual({ ok: true, value: 8 });
    const tooHigh = validateSettingValue(int, 9);
    expect(tooHigh).toMatchObject({ ok: false });
    expect(tooHigh.ok === false && tooHigh.message).toContain('maxRacePlayers');
    expect(tooHigh.ok === false && tooHigh.message).toContain('between 2 and 8');
    expect(validateSettingValue(int, 2.5)).toMatchObject({ ok: false });
    expect(validateSettingValue(int, '5')).toMatchObject({ ok: false });
  });
});

describe('SettingsService', () => {
  function setup(rows: Record<string, string> = {}) {
    const store = new Map(Object.entries(rows));
    const findUnique = jest.fn(async ({ where }: { where: { key: string } }) =>
      store.has(where.key) ? { key: where.key, value: store.get(where.key)! } : null,
    );
    const prisma = {
      systemSetting: { findUnique, findMany: jest.fn(async () => [...store].map(([key, value]) => ({ key, value }))) },
    };
    return { service: new SettingsService(prisma as unknown as PrismaService), findUnique };
  }

  it('returns the default when no row is stored', async () => {
    const { service } = setup();
    expect(await service.get('maxRacePlayers')).toBe(8);
  });

  it('returns the stored value when a row exists', async () => {
    const { service } = setup({ maxRacePlayers: '5' });
    expect(await service.get('maxRacePlayers')).toBe(5);
  });

  it('answers a second read within 30 seconds from the cache', async () => {
    jest.useFakeTimers({ now: 0 });
    const { service, findUnique } = setup();
    await service.get('registrationOpen');
    await service.get('registrationOpen');
    expect(findUnique).toHaveBeenCalledTimes(1);
    jest.setSystemTime(31_000);
    await service.get('registrationOpen');
    expect(findUnique).toHaveBeenCalledTimes(2);
    jest.useRealTimers();
  });

  it('refuses a bad value on update before touching the database', async () => {
    const { service, findUnique } = setup();
    await expect(service.update('maxRacePlayers', 99, { id: 1 })).rejects.toBeInstanceOf(BadRequestException);
    expect(findUnique).not.toHaveBeenCalled();
  });

  it('refuses an unknown key', async () => {
    const { service } = setup();
    await expect(service.get('databaseUrl' as never)).rejects.toBeInstanceOf(BadRequestException);
  });
});
