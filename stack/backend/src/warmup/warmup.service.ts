import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { streakFrom, type Streak } from './streak';

/** A UTC day (YYYY-MM-DD). */
export function utcDay(now: Date): string {
  return now.toISOString().slice(0, 10);
}

/** The warm-up streak of a user, counted in UTC days (2.6). */
@Injectable()
export class WarmupService {
  constructor(private readonly prisma: PrismaService) {}

  async streak(userId: number, now: Date = new Date()): Promise<Streak> {
    const rows = await this.prisma.warmupDay.findMany({
      where: { userId },
      select: { day: true },
      orderBy: { day: 'desc' },
      take: 400,
    });
    return streakFrom(
      rows.map((r) => r.day),
      utcDay(now),
    );
  }
}
