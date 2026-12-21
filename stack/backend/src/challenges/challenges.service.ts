import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { AuthUser } from '../auth/jwt-auth.guard';
import { PermissionsService } from '../permissions/permissions.service';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { buildChallengeText, type ChallengeText } from './challenge-text';
import type { ChallengeCreateInput } from './challenge.schemas';

const ALPHABET = 'abcdefghjkmnpqrstvwxyz23456789';
const DAY_MS = 86_400_000;

export interface ChallengeCreated {
  id: number;
  slug: string;
  expiresAt: string;
}

export interface ChallengeView {
  slug: string;
  mode: string;
  mode2: string;
  language: string;
  text: ChallengeText;
  creator: string;
  scoreToBeat: number | null;
  createdAt: string;
  expiresAt: string;
  takeable: boolean;
}

/**
 * Challenges a user shares with friends (2.6). The text is built by the server (challenge-text.ts) and stored with
 * the challenge, so it does not change after creation. A deleted or banned creator's challenges are hidden from
 * everyone except moderators, and a deleted creator shows as "deleted user".
 */
@Injectable()
export class ChallengesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly permissions: PermissionsService,
  ) {}

  async create(input: ChallengeCreateInput, me: AuthUser): Promise<ChallengeCreated> {
    const now = new Date();
    const max = Number(await this.settings.get('challengeMaxActivePerUser'));
    const active = await this.prisma.challenge.count({
      where: { creatorId: me.id, deletedAt: null, expiresAt: { gt: now } },
    });
    if (active >= max) {
      throw new ConflictException(`You already have ${active} active challenges. Let one expire or delete it first.`);
    }
    const built = await buildChallengeText(
      { mode: input.mode, mode2: input.mode2, language: input.language, codeLanguage: input.codeLanguage },
      this.prisma,
      now,
    );
    if (built.words.length > 2000) throw new BadRequestException('That challenge is too long');
    const days = input.expiresInDays ?? Number(await this.settings.get('challengeDefaultExpiryDays'));
    const expiresAt = new Date(now.getTime() + days * DAY_MS);
    const slug = await this.freshSlug();
    const row = await this.prisma.challenge.create({
      data: {
        slug,
        creatorId: me.id,
        language: input.language,
        mode: input.mode,
        mode2: built.mode2,
        text: JSON.stringify(built),
        scoreToBeat: input.scoreToBeat ?? null,
        expiresAt,
      },
      select: { id: true, slug: true, expiresAt: true },
    });
    return { id: row.id, slug: row.slug, expiresAt: row.expiresAt.toISOString() };
  }

  /** The challenge as a visitor sees it. Missing, deleted, or banned-creator challenges are 404 (moderators excepted). */
  async view(slug: string, viewer: AuthUser | undefined): Promise<ChallengeView> {
    const row = await this.prisma.challenge.findUnique({
      where: { slug },
      select: {
        slug: true, mode: true, mode2: true, language: true, text: true, scoreToBeat: true, createdAt: true,
        expiresAt: true, deletedAt: true, creatorId: true,
        creator: { select: { name: true, bannedAt: true } },
      },
    });
    if (!row || row.deletedAt) throw new NotFoundException('No challenge with that link');
    const moderator = viewer ? await this.permissions.has(viewer.id, 'challenges.manage') : false;
    if (row.creator?.bannedAt && !moderator) throw new NotFoundException('No challenge with that link');
    const now = Date.now();
    return {
      slug: row.slug,
      mode: row.mode,
      mode2: row.mode2,
      language: row.language,
      text: JSON.parse(row.text) as ChallengeText,
      creator: row.creator?.name ?? 'deleted user',
      scoreToBeat: row.scoreToBeat,
      createdAt: row.createdAt.toISOString(),
      expiresAt: row.expiresAt.toISOString(),
      takeable: row.expiresAt.getTime() > now && !row.creator?.bannedAt,
    };
  }

  /** The creator, or a moderator with challenges.manage, may delete a challenge. Deletion is soft. */
  async remove(id: number, me: AuthUser): Promise<{ ok: true }> {
    const row = await this.prisma.challenge.findUnique({ where: { id }, select: { creatorId: true, deletedAt: true } });
    if (!row || row.deletedAt) throw new NotFoundException('No challenge with that id');
    const isCreator = row.creatorId === me.id;
    if (!isCreator && !(await this.permissions.has(me.id, 'challenges.manage'))) {
      throw new ForbiddenException('Only the creator or a moderator can delete this challenge');
    }
    await this.prisma.writeTx(async (tx) => {
      await tx.challenge.update({ where: { id }, data: { deletedAt: new Date() } });
      if (!isCreator) {
        await tx.adminAction.create({
          data: { adminId: me.id, action: 'challenge_delete', target: `challenge:${id}`, note: null },
        });
      }
    });
    return { ok: true };
  }

  private async freshSlug(): Promise<string> {
    for (let attempt = 0; attempt < 5; attempt++) {
      let slug = '';
      for (let i = 0; i < 10; i++) slug += ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
      if (!(await this.prisma.challenge.findUnique({ where: { slug }, select: { id: true } }))) return slug;
    }
    throw new ConflictException('Could not create a challenge right now. Try again.');
  }
}
