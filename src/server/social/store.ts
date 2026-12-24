import 'server-only';
import { randomUUID } from 'node:crypto';
import type { z } from 'zod';
import type { User } from '@/generated/prisma/client';
import type { Prisma } from '@/generated/prisma/client';
import {
  SOCIAL_KINDS,
  SOCIAL_SCHEMAS,
  type SocialData,
  type SocialKind,
  type SocialRecord,
} from '@/lib/social/schema';
import { audit } from '../audit/audit';
import { db } from '../db';
import { HttpError, Problems } from '../http/problem';

/**
 * The panel's "Redes sociais" (2026-12-24): the team's posts, ideas, cases and goals. The numbers
 * come from the networks (sync.ts).
 * Every write is validated by kind and goes to the audit log (the kind and the id, never the text).
 */
export const SOCIAL_MAX = 5000;
type Ctx = { actor: User; requestId: string | null };

export function isSocialKind(v: string): v is SocialKind {
  return (SOCIAL_KINDS as string[]).includes(v);
}

function parse<K extends SocialKind>(kind: K, input: unknown): SocialData<K> {
  const r = (SOCIAL_SCHEMAS[kind] as unknown as z.ZodType<SocialData<K>>).safeParse(input);
  if (!r.success) {
    throw Problems.validation(
      r.error.issues.slice(0, 20).map((i) => ({ path: i.path.join('.'), message: i.message })),
    );
  }
  return r.data;
}

/** A row as stored; a post from before the numbers came by themselves still has typed ones. */
function stored(kind: string, data: unknown): unknown {
  if (kind !== 'post' || typeof data !== 'object' || data === null) return data;
  const { views: _v, likes: _l, comments: _c, ...rest } = data as Record<string, unknown>;
  return rest;
}
export function postOf(data: unknown): SocialData<'post'> | null {
  return SOCIAL_SCHEMAS.post.safeParse(stored('post', data)).data ?? null;
}

type Bag<K extends SocialKind> = { [P in K]: SocialRecord<P>[] };

/** The team's records of these kinds, oldest first. A row of an older shape is left out. */
export async function readSocial<K extends SocialKind>(kinds: readonly K[]): Promise<Bag<K>> {
  const out = Object.fromEntries(kinds.map((k) => [k, []])) as unknown as Bag<K>;
  const rows = await db().panelRecord.findMany({
    where: { kind: { in: [...kinds] } },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    take: SOCIAL_MAX,
  });
  for (const row of rows) {
    const r = SOCIAL_SCHEMAS[row.kind as K].safeParse(stored(row.kind, row.data));
    if (r.success) {
      (out[row.kind as K] as { id: string; version: number; data: unknown }[]).push({
        id: row.id,
        version: row.version,
        data: r.data,
      });
    }
  }
  return out;
}

const log = (ctx: Ctx, op: 'create' | 'update' | 'delete', kind: SocialKind, id: string) => ({
  action: `social.${op}` as const,
  actor: ctx.actor,
  requestId: ctx.requestId,
  targetType: 'PanelRecord',
  targetId: id,
  metadata: { kind },
});

export async function createSocial<K extends SocialKind>(
  ctx: Ctx,
  kind: K,
  input: unknown,
): Promise<SocialRecord<K>> {
  const data = parse(kind, input);
  const id = randomUUID();
  await db().$transaction(async (t) => {
    if ((await t.panelRecord.count()) >= SOCIAL_MAX) {
      throw new HttpError(
        409,
        'PANEL_FULL',
        'Chegou ao limite de registros. Apague alguns antigos.',
      );
    }
    await t.panelRecord.create({
      data: { id, kind, data: data as Prisma.InputJsonValue, editedById: ctx.actor.id },
    });
    await audit(log(ctx, 'create', kind, id), t);
  });
  return { id, version: 1, data };
}

export async function updateSocial<K extends SocialKind>(
  ctx: Ctx,
  kind: K,
  id: string,
  expectedVersion: number,
  input: unknown,
): Promise<SocialRecord<K>> {
  const data = parse(kind, input);
  await db().$transaction(async (t) => {
    const res = await t.panelRecord.updateMany({
      where: { id, kind, version: expectedVersion },
      data: {
        data: data as Prisma.InputJsonValue,
        version: { increment: 1 },
        editedById: ctx.actor.id,
      },
    });
    if (res.count !== 1) {
      if (!(await t.panelRecord.count({ where: { id, kind } }))) throw Problems.notFound();
      throw new HttpError(
        409,
        'RECORD_CHANGED',
        'Outra pessoa mudou isso agora. Recarregue a página.',
      );
    }
    await audit(log(ctx, 'update', kind, id), t);
  });
  return { id, version: expectedVersion + 1, data };
}

export async function deleteSocial(ctx: Ctx, kind: SocialKind, id: string): Promise<void> {
  await db().$transaction(async (t) => {
    const res = await t.panelRecord.deleteMany({ where: { id, kind } });
    if (res.count !== 1) throw Problems.notFound();
    await audit(log(ctx, 'delete', kind, id), t);
  });
}
