import 'server-only';
import { randomUUID } from 'node:crypto';
import type { z } from 'zod';
import {
  PERSONAL_KINDS,
  PERSONAL_SCHEMAS,
  type PersonalData,
  type PersonalKind,
  type PersonalPrefs,
  type PersonalRecordView,
} from '@/lib/personal/schema';
import { db } from '../db';
import { HttpError, Problems } from '../http/problem';
import { logger } from '../log';
import { decryptRecord, encryptRecord, personalKeyReady } from './crypto';

/**
 * The panel's "Vida pessoal" (2026-12-24). Every read and write is by owner: there is no way to
 * ask for someone else's records, whatever the role. Nothing here goes to the audit log — it is
 * read by the whole team, and these records are nobody else's business.
 */
export const PERSONAL_MAX = 6000;

export const PersonalProblems = {
  closed: () =>
    new HttpError(
      503,
      'PERSONAL_CLOSED',
      'A chave dos dados pessoais ainda não está no servidor. O próximo deploy cria.',
    ),
  full: () =>
    new HttpError(409, 'PERSONAL_FULL', 'Chegou ao limite de registros. Apague alguns antigos.'),
  changed: () =>
    new HttpError(409, 'RECORD_CHANGED', 'Isso mudou em outra aba. Recarregue a página.'),
};

export function isPersonalKind(v: string): v is PersonalKind {
  return (PERSONAL_KINDS as string[]).includes(v);
}

/** The input for a kind, or the same validation problem as any other form. */
export function parsePersonal<K extends PersonalKind>(kind: K, input: unknown): PersonalData<K> {
  const r = (PERSONAL_SCHEMAS[kind] as unknown as z.ZodType<PersonalData<K>>).safeParse(input);
  if (!r.success) {
    throw Problems.validation(
      r.error.issues.slice(0, 20).map((i) => ({ path: i.path.join('.'), message: i.message })),
    );
  }
  return r.data;
}

function open<K extends PersonalKind>(row: {
  id: string;
  userId: string;
  kind: string;
  data: Uint8Array;
  version: number;
}): PersonalRecordView<K> | null {
  try {
    const kind = row.kind as K;
    const data = parsePersonal(kind, decryptRecord(row.data, row));
    return { id: row.id, version: row.version, data };
  } catch {
    // a row this key can't open (restored without its key): the rest of the page still works
    logger.error({ kind: row.kind, record: row.id }, 'personal record could not be opened');
    return null;
  }
}

type Bag<K extends PersonalKind> = { [P in K]: PersonalRecordView<P>[] };

/** The owner's records of these kinds, oldest first. */
export async function readPersonal<K extends PersonalKind>(
  userId: string,
  kinds: readonly K[],
): Promise<Bag<K>> {
  const out = Object.fromEntries(kinds.map((k) => [k, []])) as unknown as Bag<K>;
  if (!personalKeyReady()) return out;
  const rows = await db().personalRecord.findMany({
    where: { userId, kind: { in: [...kinds] } },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  });
  for (const row of rows) {
    const r = open<K>(row);
    if (r) (out[row.kind as K] as PersonalRecordView<K>[]).push(r);
  }
  return out;
}

export async function createPersonal<K extends PersonalKind>(
  userId: string,
  kind: K,
  input: unknown,
): Promise<PersonalRecordView<K>> {
  if (!personalKeyReady()) throw PersonalProblems.closed();
  const data = parsePersonal(kind, input);
  if ((await db().personalRecord.count({ where: { userId } })) >= PERSONAL_MAX) {
    throw PersonalProblems.full();
  }
  const id = randomUUID();
  await db().personalRecord.create({
    data: { id, userId, kind, data: encryptRecord(data, { userId, kind, id }) },
  });
  return { id, version: 1, data };
}

export async function updatePersonal<K extends PersonalKind>(
  userId: string,
  kind: K,
  id: string,
  expectedVersion: number,
  input: unknown,
): Promise<PersonalRecordView<K>> {
  if (!personalKeyReady()) throw PersonalProblems.closed();
  const data = parsePersonal(kind, input);
  const res = await db().personalRecord.updateMany({
    where: { id, userId, kind, version: expectedVersion },
    data: { data: encryptRecord(data, { userId, kind, id }), version: { increment: 1 } },
  });
  if (res.count !== 1) {
    const there = await db().personalRecord.count({ where: { id, userId, kind } });
    throw there ? PersonalProblems.changed() : Problems.notFound();
  }
  return { id, version: expectedVersion + 1, data };
}

export async function deletePersonal(userId: string, kind: PersonalKind, id: string) {
  const res = await db().personalRecord.deleteMany({ where: { id, userId, kind } });
  if (res.count !== 1) throw Problems.notFound();
}

// ── preferences: one record ──

export async function readPrefs(userId: string): Promise<PersonalPrefs> {
  const { prefs } = await readPersonal(userId, ['prefs']);
  return prefs.at(-1)?.data ?? {};
}

/** Replaces the settings whole (the last tab to save wins: nothing here can be lost for good). */
export async function savePrefs(userId: string, input: unknown): Promise<PersonalPrefs> {
  if (!personalKeyReady()) throw PersonalProblems.closed();
  const data = parsePersonal('prefs', input);
  const id = randomUUID();
  await db().$transaction([
    db().personalRecord.deleteMany({ where: { userId, kind: 'prefs' } }),
    db().personalRecord.create({
      data: { id, userId, kind: 'prefs', data: encryptRecord(data, { userId, kind: 'prefs', id }) },
    }),
  ]);
  return data;
}

/** Everything, readable, for "Baixar meus dados" (LGPD). */
export async function exportPersonal(userId: string) {
  const all = await readPersonal(userId, PERSONAL_KINDS);
  return Object.fromEntries(
    PERSONAL_KINDS.map((k) => [k, (all[k] as { data: unknown }[]).map((r) => r.data)]),
  );
}
