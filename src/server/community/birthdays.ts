import 'server-only';
import { z } from 'zod';
import type { Role } from '@/generated/prisma/client';
import { daysUntil, isValidBirthday } from '@/lib/birthdays';
import type { NameBadge } from '@/lib/name-badge';
import { audit } from '../audit/audit';
import { db } from '../db';
import { HttpError, Problems } from '../http/problem';
import { nameBadgeOf, nameBadgeUserSelect } from './name-badge';
import { publicCached } from '@/server/cache/public';

/**
 * Birthdays (2026-12-18, docs/phase-6/README.md §71). The team sets a viewer's day and month in
 * Admin › Aniversários (people can't set their own); the public "Aniversários" tab lists the next
 * ones by @username. Only active accounts with a username are listed; the year is never stored.
 */
type Ctx = { actor: { id: string; role: Role }; requestId: string | null };

const username = z
  .string()
  .trim()
  .transform((s) => s.replace(/^@/, '').toLowerCase())
  .pipe(z.string().regex(/^[a-z0-9_]{3,20}$/));

/** `date: null` removes the birthday */
export const birthdayInput = z
  .object({
    username,
    date: z
      .object({ month: z.number().int().min(1).max(12), day: z.number().int().min(1).max(31) })
      .strict()
      .nullable(),
  })
  .strict();

const notFoundUser = () =>
  new HttpError(404, 'USER_NOT_FOUND', 'Ninguém com esse nome de usuário.');

export type AdminBirthday = {
  username: string;
  avatarKey: string;
  month: number;
  day: number;
  /** days until the next one (0 = today) */
  inDays: number;
  /** listed on the public tab (active account) */
  listed: boolean;
};

export async function adminBirthdays(now = new Date()): Promise<AdminBirthday[]> {
  const rows = await db().birthday.findMany({
    include: { user: { select: { username: true, avatarKey: true, status: true } } },
  });
  return rows
    .filter((r) => r.user.username)
    .map((r) => ({
      username: r.user.username!,
      avatarKey: r.user.avatarKey,
      month: r.month,
      day: r.day,
      inDays: daysUntil(r.month, r.day, now),
      listed: r.user.status === 'ACTIVE',
    }))
    .sort((a, b) => a.inDays - b.inDays || a.username.localeCompare(b.username));
}

export async function putBirthday(ctx: Ctx, input: z.infer<typeof birthdayInput>) {
  if (input.date === null) return removeBirthday(ctx, input.username);
  const { month, day } = input.date;
  if (!isValidBirthday(month, day)) {
    throw Problems.validation([{ path: 'date.day', message: 'Esse dia não existe nesse mês.' }]);
  }
  const user = await db().user.findUnique({
    where: { username: input.username },
    select: { id: true },
  });
  if (!user) throw notFoundUser();
  await db().$transaction(async (t) => {
    const before = await t.birthday.findUnique({ where: { userId: user.id } });
    await t.birthday.upsert({
      where: { userId: user.id },
      create: { userId: user.id, month, day },
      update: { month, day },
    });
    await audit(
      {
        action: 'birthday.set',
        actor: ctx.actor,
        requestId: ctx.requestId,
        targetType: 'User',
        targetId: user.id,
        metadata: { changed: Boolean(before) },
      },
      t,
    );
  });
  return { birthdays: await adminBirthdays() };
}

async function removeBirthday(ctx: Ctx, username: string) {
  const user = await db().user.findUnique({
    where: { username },
    select: { id: true },
  });
  if (!user) throw notFoundUser();
  await db().$transaction(async (t) => {
    const gone = await t.birthday.deleteMany({ where: { userId: user.id } });
    if (gone.count) {
      await audit(
        {
          action: 'birthday.remove',
          actor: ctx.actor,
          requestId: ctx.requestId,
          targetType: 'User',
          targetId: user.id,
          metadata: {},
        },
        t,
      );
    }
  });
  return { birthdays: await adminBirthdays() };
}

export type PublicBirthday = {
  username: string;
  avatarKey: string;
  badge: NameBadge | null;
  month: number;
  day: number;
  inDays: number;
};

/** The public tab: everyone listed, from today on, for the next 365 days. */
async function upcomingBirthdaysFresh(now = new Date()): Promise<PublicBirthday[]> {
  const rows = await db().birthday.findMany({
    where: { user: { status: 'ACTIVE', username: { not: null } } },
    include: { user: { select: { username: true, avatarKey: true, ...nameBadgeUserSelect } } },
  });
  return rows
    .map((r) => ({
      username: r.user.username!,
      avatarKey: r.user.avatarKey,
      badge: nameBadgeOf(r.user),
      month: r.month,
      day: r.day,
      inDays: daysUntil(r.month, r.day, now),
    }))
    .sort((a, b) => a.inDays - b.inDays || a.username.localeCompare(b.username));
}

/** Read from memory for a few seconds (2026-12-19, src/server/cache/public.ts). */
export const upcomingBirthdays = publicCached(
  'community.upcomingBirthdays',
  upcomingBirthdaysFresh,
);
