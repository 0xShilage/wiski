import 'server-only';
import { z } from 'zod';
import type { Prisma, Role, User } from '@/generated/prisma/client';
import {
  ACCESS_PLACES,
  LEVELS,
  type AccessMap,
  type AccessPlace,
  type Level,
} from '@/lib/admin/access';
import { audit } from '../audit/audit';
import { db } from '../db';
import { HttpError, Problems } from '../http/problem';

/** "Quem pode o quê" (2026-12-24), one row in AppSetting: { userId: { place: level } }. */
const KEY = 'team.access';
export const placeSchema = z.enum(
  ACCESS_PLACES.map((p) => p.id) as [AccessPlace, ...AccessPlace[]],
);
export const levelSchema = z.enum(LEVELS.map((l) => l.id) as [Level, ...Level[]]);
const stored = z.record(z.string(), z.partialRecord(placeSchema, levelSchema));

async function readAll(): Promise<Record<string, AccessMap>> {
  const row = await db().appSetting.findUnique({ where: { key: KEY } });
  // a value nobody can read is an error for moderators, never an open door
  return row ? (stored.parse(row.value) as Record<string, AccessMap>) : {};
}

/** What this person's table says; only a MODERATOR can have limits. */
export async function accessOf(user: { id: string; role: Role }): Promise<AccessMap> {
  return user.role === 'MODERATOR' ? ((await readAll())[user.id] ?? {}) : {};
}

export type TeamAccess = { id: string; username: string; access: AccessMap }[];
export async function teamAccess(): Promise<TeamAccess> {
  const [all, mods] = await Promise.all([
    readAll(),
    db().user.findMany({
      where: { role: 'MODERATOR', status: 'ACTIVE' },
      orderBy: { username: 'asc' },
      select: { id: true, username: true },
    }),
  ]);
  return mods.map((m) => ({
    id: m.id,
    username: m.username ?? 'sem nome',
    access: all[m.id] ?? {},
  }));
}

export async function setAccess(
  ctx: { actor: User; requestId: string | null },
  input: { userId: string; place: AccessPlace; level: Level },
): Promise<TeamAccess> {
  const user = await db().user.findUnique({ where: { id: input.userId } });
  if (!user || user.role !== 'MODERATOR') throw Problems.notFound();
  const changed = () =>
    new HttpError(409, 'ACCESS_CHANGED', 'Outra pessoa mudou isto agora. Recarregue a página.');
  await db().$transaction(async (t) => {
    const row = await t.appSetting.findUnique({ where: { key: KEY } });
    const all = row ? (stored.parse(row.value) as Record<string, AccessMap>) : {};
    const mine: AccessMap = { ...all[user.id], [input.place]: input.level };
    if (input.level === 'edit') delete mine[input.place]; // everything = no limit written
    const next = { ...all, [user.id]: mine };
    if (!Object.keys(mine).length) delete next[user.id];
    // two changes at once: the second is refused instead of undoing the first
    const { count } = row
      ? await t.appSetting.updateMany({
          where: { key: KEY, value: { equals: row.value as Prisma.InputJsonValue } },
          data: { value: next },
        })
      : await t.appSetting.createMany({ data: [{ key: KEY, value: next }], skipDuplicates: true });
    if (count !== 1) throw changed();
    await audit(
      {
        action: 'team.access',
        actor: ctx.actor,
        requestId: ctx.requestId,
        targetType: 'User',
        targetId: user.id,
        metadata: { place: input.place, level: input.level },
      },
      t,
    );
  });
  return teamAccess();
}
