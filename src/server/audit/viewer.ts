import 'server-only';
import type { Prisma } from '@/generated/prisma/client';
import { actionPt, HISTORY_AREAS, type HistoryArea } from '@/lib/admin/history';
import { db } from '../db';

/**
 * Read-only audit log for the streamer (05 §13): newest first, filter by action prefix or actor,
 * keyset by id. CSV export neutralises formula injection (cells starting with = + - @ tab CR get
 * a leading apostrophe — 05 §8 sinks).
 */
const PAGE = 50;

type Filter = { action?: string; area?: HistoryArea; actor?: string };

function areaWhere(area: HistoryArea): Prisma.AuditLogWhereInput {
  const { prefixes } = HISTORY_AREAS.find((a) => a.id === area)!;
  const OR: Prisma.AuditLogWhereInput[] = prefixes.map((p) => ({ action: { startsWith: p } }));
  // an access that ended is about signing in, though its name starts like a live's
  if (area === 'agenda') return { OR, NOT: { action: 'session.revoke' } };
  return { OR: area === 'entrada' ? [...OR, { action: 'session.revoke' }] : OR };
}

export async function auditPage(q: Filter & { before?: string }) {
  const where: Prisma.AuditLogWhereInput = {
    ...(q.area ? { AND: [areaWhere(q.area)] } : {}),
    ...(q.action ? { action: { startsWith: q.action } } : {}),
    ...(q.actor ? { actorId: q.actor } : {}),
    ...(q.before ? { id: { lt: BigInt(q.before) } } : {}),
  };
  const rows = await db().auditLog.findMany({
    where,
    orderBy: { id: 'desc' },
    take: PAGE + 1,
    select: {
      id: true,
      at: true,
      actorId: true,
      actorRole: true,
      action: true,
      targetType: true,
      targetId: true,
      metadata: true,
      requestId: true,
    },
  });
  const more = rows.length > PAGE;
  const shown = rows.slice(0, PAGE);
  const actors = await db().user.findMany({
    where: {
      id: { in: [...new Set(shown.map((r) => r.actorId).filter((x): x is string => !!x))] },
    },
    select: { id: true, username: true },
  });
  const name = new Map(actors.map((a) => [a.id, a.username]));
  const about = await targetNames(shown);
  return {
    entries: shown.map((r) => ({
      id: r.id.toString(),
      at: r.at.toISOString(),
      actor: r.actorId
        ? name.get(r.actorId)
          ? `@${name.get(r.actorId)}`
          : 'conta removida'
        : 'sistema',
      actorId: r.actorId,
      actorRole: r.actorRole,
      action: r.action,
      targetType: r.targetType,
      targetId: r.targetId,
      about: about.get(r.targetId ?? '') ?? null,
      metadata: r.metadata,
      requestId: r.requestId,
    })),
    next: more ? shown.at(-1)!.id.toString() : null,
  };
}

/** Titles, @people and order codes behind the ids, so a line can be read. */
async function targetNames(rows: { targetType: string; targetId: string | null }[]) {
  const ids = (type: string) => [
    ...new Set(rows.filter((r) => r.targetType === type && r.targetId).map((r) => r.targetId!)),
  ];
  const uuids = (type: string) => ids(type).filter((x) => /^[0-9a-f-]{36}$/i.test(x));
  const [items, users, orders] = await Promise.all([
    db().catalogItem.findMany({
      where: { id: { in: uuids('CatalogItem') } },
      select: { id: true, title: true },
    }),
    db().user.findMany({
      where: { id: { in: uuids('User') } },
      select: { id: true, username: true },
    }),
    db().order.findMany({
      where: { id: { in: uuids('Order') } },
      select: { id: true, publicCode: true },
    }),
  ]);
  return new Map<string, string>([
    ...items.map((i) => [i.id, i.title] as const),
    ...users.flatMap((u) => (u.username ? [[u.id, `@${u.username}`] as const] : [])),
    ...orders.map((o) => [o.id, o.publicCode] as const),
  ]);
}

/** What a person does to their own account or as a viewer, not for the site. */
const NOT_WORK = [
  'auth.',
  'passkey.',
  'totp.',
  'mfa.',
  'audit.',
  'media.',
  'session.revoke',
  'user.onboarding',
  'user.username',
  'user.avatar',
  'user.achievements',
  'user.nameBadge',
  'user.export',
  'order.create',
  'order.cancel',
  'order.claim',
];
/** The team's last changes, for Hoje › "Feito pela equipe": no sign-ins, no exports. */
export async function teamActivity(take = 5) {
  const rows = await db().auditLog.findMany({
    where: {
      actorRole: { in: ['MODERATOR', 'SUPER_MODERATOR', 'STREAMER'] },
      NOT: NOT_WORK.map((p) => ({ action: { startsWith: p } })),
    },
    orderBy: { id: 'desc' },
    take,
    select: {
      id: true,
      at: true,
      actorId: true,
      action: true,
      targetType: true,
      targetId: true,
      metadata: true,
    },
  });
  const [about, people] = await Promise.all([
    targetNames(rows),
    db().user.findMany({
      where: { id: { in: rows.flatMap((r) => (r.actorId ? [r.actorId] : [])) } },
      select: { id: true, username: true },
    }),
  ]);
  const name = new Map(people.map((p) => [p.id, p.username]));
  return rows.map((r) => ({
    id: r.id.toString(),
    at: r.at.toISOString(),
    who: name.get(r.actorId ?? '') ?? null,
    did: actionPt(r.action, r.metadata),
    about: about.get(r.targetId ?? '') ?? null,
  }));
}

/** Who can be picked in the history: the team of today. */
export async function historyPeople() {
  const rows = await db().user.findMany({
    where: { role: { not: 'USER' }, username: { not: null } },
    orderBy: { username: 'asc' },
    select: { id: true, username: true },
  });
  return rows.map((r) => ({ id: r.id, username: r.username! }));
}

/** A CSV cell that a spreadsheet will show as text, never evaluate. */
export function csvCell(v: unknown): string {
  let s = v === null || v === undefined ? '' : typeof v === 'string' ? v : JSON.stringify(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export async function auditCsv(q: Filter, maxRows = 5000) {
  const lines = ['id,at,actor,role,action,targetType,targetId,metadata,requestId'];
  let before: string | undefined;
  let count = 0;
  while (count < maxRows) {
    const page = await auditPage({ ...q, ...(before ? { before } : {}) });
    for (const e of page.entries) {
      lines.push(
        [
          e.id,
          e.at,
          e.actor,
          e.actorRole,
          e.action,
          e.targetType,
          e.targetId,
          e.metadata,
          e.requestId,
        ]
          .map(csvCell)
          .join(','),
      );
      count++;
    }
    if (!page.next) break;
    before = page.next;
  }
  return { csv: lines.join('\r\n') + '\r\n', rows: count };
}
