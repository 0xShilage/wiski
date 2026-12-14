import 'server-only';
import { z } from 'zod';
import type { Role } from '@/generated/prisma/client';
import { OSCARS_DEFAULT, randomNomineeId, type OscarsBoard } from '@/lib/oscars';
import { audit } from '../audit/audit';
import { db } from '../db';
import { Problems } from '../http/problem';
import { logger } from '../log';
import { plainText } from '../text/sanitize';

/**
 * The Oscar board (2026-12-12, src/lib/oscars.ts): one AppSetting row, `oscars`, written from
 * Admin › Oscar (moderators and the streamer) and audited. Saving is a compare-and-set on the
 * row's `updatedAt` (`version`), so two people editing at once can't overwrite each other.
 */
type Ctx = { actor: { id: string; role: Role }; requestId: string | null };

const KEY = 'oscars';
const text = (max: number) =>
  z
    .string()
    .max(max * 2)
    .transform((s) => plainText(s))
    .pipe(z.string().max(max));

/** a nominee's id on the board (2026-12-13); boards saved before ids get them on read */
export const NOMINEE_ID = /^[a-z0-9]{1,16}$/;
export const CATEGORY_KEY = /^[a-z0-9-]{2,40}$/;

const nominee = z
  .object({
    id: z.string().regex(NOMINEE_ID).optional(),
    name: text(120).pipe(z.string().min(1, 'Escreva o nome do indicado.')),
    work: text(120)
      .nullable()
      .transform((s) => (s ? s : null)),
    winner: z.boolean(),
  })
  .strict();

const category = z
  .object({
    key: z.string().regex(CATEGORY_KEY),
    name: text(80).pipe(z.string().min(2, 'Dê um nome à categoria.')),
    note: text(80)
      .nullable()
      .transform((s) => (s ? s : null)),
    nominees: z.array(nominee).max(20),
  })
  .strict();

const board = z
  .object({
    edition: z.number().int().min(1).max(200),
    ceremonyAt: z.iso.datetime({ offset: true }),
    nominationsOn: z.iso.date(),
    categories: z.array(category).min(1).max(40),
  })
  .strict();

export const oscarsInput = z
  .object({
    /** the `version` the editor loaded; null when the board was never saved */
    version: z.string().max(40).nullable(),
    board,
  })
  .strict();

export type OscarsView = { board: OscarsBoard; version: string | null };
type ParsedBoard = z.infer<typeof board>;

/** Fills the ids a nominee lacks: `n1`, `n2`… by position on read, random ones on save. */
function withIds(b: ParsedBoard, id: (i: number) => string): OscarsBoard {
  return {
    ...b,
    ceremonyAt: new Date(b.ceremonyAt).toISOString(),
    categories: b.categories.map((c) => ({
      ...c,
      nominees: c.nominees.map((n, i) => ({ ...n, id: n.id ?? id(i) })),
    })),
  };
}

export async function getOscars(): Promise<OscarsView> {
  try {
    const row = await db().appSetting.findUnique({ where: { key: KEY } });
    const p = board.safeParse(row?.value);
    if (row && p.success) {
      return {
        board: withIds(p.data, (i) => `n${i + 1}`),
        version: row.updatedAt.toISOString(),
      };
    }
    if (row) logger.warn('oscars setting unreadable; showing the defaults');
    return { board: OSCARS_DEFAULT, version: row ? row.updatedAt.toISOString() : null };
  } catch (err) {
    logger.warn({ err }, 'oscars unavailable');
    return { board: OSCARS_DEFAULT, version: null };
  }
}

/** The board plus the server's clock, for the page's countdown (its first render). */
export async function oscarsAt(now = new Date()): Promise<OscarsView & { now: number }> {
  return { ...(await getOscars()), now: now.getTime() };
}

export async function setOscars(ctx: Ctx, input: z.infer<typeof oscarsInput>): Promise<OscarsView> {
  const next = withIds(input.board, () => randomNomineeId());
  const errors: { path: string; message: string }[] = [];
  const keys = new Set<string>();
  next.categories.forEach((c, i) => {
    if (keys.has(c.key)) errors.push({ path: `board.categories.${i}.key`, message: 'Repetida.' });
    keys.add(c.key);
    if (new Set(c.nominees.map((n) => n.id)).size !== c.nominees.length) {
      errors.push({ path: `board.categories.${i}.nominees`, message: 'Indicado repetido.' });
    }
    if (c.nominees.filter((n) => n.winner).length > 1) {
      errors.push({
        path: `board.categories.${i}.nominees`,
        message: `“${c.name}”: marque só um vencedor.`,
      });
    }
  });
  if (errors.length) throw Problems.validation(errors);

  const value: OscarsBoard = next;
  await db().$transaction(async (t) => {
    const row = await t.appSetting.findUnique({ where: { key: KEY } });
    const current = row ? row.updatedAt.toISOString() : null;
    if (current !== input.version) {
      throw Problems.conflict(
        'OSCARS_CHANGED',
        'Alguém salvou o quadro do Oscar enquanto você editava. Recarregue a página e refaça a mudança.',
      );
    }
    await t.appSetting.upsert({
      where: { key: KEY },
      create: { key: KEY, value },
      update: { value },
    });
    await audit(
      {
        action: 'oscars.update',
        actor: ctx.actor,
        requestId: ctx.requestId,
        targetType: 'AppSetting',
        targetId: KEY,
        metadata: {
          categories: value.categories.length,
          nominees: value.categories.reduce((n, c) => n + c.nominees.length, 0),
          winners: value.categories.filter((c) => c.nominees.some((n) => n.winner)).length,
        },
      },
      t,
    );
  });
  return getOscars();
}
