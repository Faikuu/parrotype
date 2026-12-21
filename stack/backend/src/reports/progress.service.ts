import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { computeProgress, type ProgressReport, type ProgressRow } from './progress';

const MONTH = /^(\d{4})-(0[1-9]|1[0-2])$/;

/** The progress report of one month for a user (2.6). Computed on request from the stored results. */
@Injectable()
export class ProgressService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
  ) {}

  async month(userId: number, month: string, now: Date = new Date()): Promise<ProgressReport> {
    if (!(await this.settings.get('progressReportsEnabled'))) throw new NotFoundException('Progress reports are not available right now');
    const match = MONTH.exec(month);
    if (!match) throw new BadRequestException('month must look like 2027-01');
    if (month > now.toISOString().slice(0, 7)) throw new BadRequestException('That month has not started yet');

    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { createdAt: true } });
    if (!user) throw new NotFoundException('No such account');
    if (month < user.createdAt.toISOString().slice(0, 7)) {
      throw new BadRequestException('That month is before your account existed');
    }

    const [year, mon] = [Number(match[1]), Number(match[2])];
    const start = new Date(Date.UTC(year, mon - 1, 1));
    const end = new Date(Date.UTC(year, mon, 1));
    const prevStart = new Date(Date.UTC(year, mon - 2, 1));
    const [rows, previous] = await Promise.all([
      this.results(userId, start, end),
      this.results(userId, prevStart, start),
    ]);
    return computeProgress(rows, month, previous);
  }

  private async results(userId: number, from: Date, to: Date): Promise<ProgressRow[]> {
    const rows = await this.prisma.result.findMany({
      where: { userId, createdAt: { gte: from, lt: to } },
      select: {
        wpm: true, accuracy: true, consistency: true, durationMs: true, mode: true, mode2: true,
        language: true, verified: true, createdAt: true,
      },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() }));
  }
}
