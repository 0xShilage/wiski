import 'server-only';
import type { Prisma } from '@/generated/prisma/client';
import {
  FEED_KEYS,
  type CasesFeed,
  type FeedKey,
  type FeedMap,
  type FeedView,
} from '@/lib/feeds/types';
import { db } from '../db';
import { logger } from '../log';
import { readSocial } from '../social/store';
import { readCases, readNetflix, readTrends, readWiki } from './read';

/**
 * The lists the panel shows from outside (2026-12-24), one row each in FeedCache. The worker reads
 * them on their own rhythm; "Buscar agora" asks for one at once. A failure keeps the last good
 * list and says so; nothing here ever stops a page.
 */
const MIN = 60_000;
const EVERY: Record<FeedKey, number> = {
  cases: 30 * MIN,
  'trends:BR': 60 * MIN,
  'trends:US': 60 * MIN,
  'wiki:pt': 6 * 60 * MIN,
  'wiki:en': 6 * 60 * MIN,
  'netflix:BR': 12 * 60 * MIN,
  'netflix:MUNDO': 12 * 60 * MIN,
};
/** "Buscar agora" twice in a row reads once. */
const AGAIN = 2 * MIN;

const isKey = (k: string): k is FeedKey => (FEED_KEYS as readonly string[]).includes(k);

async function read(key: FeedKey): Promise<FeedMap[FeedKey]> {
  switch (key) {
    case 'cases': {
      const [row, { source, watch }] = await Promise.all([
        db().feedCache.findUnique({ where: { key } }),
        readSocial(['source', 'watch']),
      ]);
      return readCases(
        row ? (row.data as unknown as CasesFeed) : null,
        new Set(source.map((s) => s.data.source)),
        watch.map((w) => w.data.title),
      );
    }
    case 'trends:BR':
      return readTrends('BR');
    case 'trends:US':
      return readTrends('US');
    case 'wiki:pt':
      return readWiki('pt');
    case 'wiki:en':
      return readWiki('en');
    case 'netflix:BR':
      return readNetflix('BR');
    case 'netflix:MUNDO':
      return readNetflix('MUNDO');
  }
}

export async function refreshFeed(key: FeedKey, now = new Date()): Promise<boolean> {
  try {
    const data = (await read(key)) as unknown as Prisma.InputJsonValue;
    const set = { data, fetchedAt: now, triedAt: now, error: null };
    await db().feedCache.upsert({ where: { key }, create: { key, ...set }, update: set });
    return true;
  } catch (err) {
    const error = (err instanceof Error ? err.message : 'unknown').slice(0, 200);
    logger.warn({ feed: key, err: error }, 'feed could not be read');
    // the first try ever: an empty row, so it waits its turn like the others
    await db().feedCache.upsert({
      where: { key },
      create: { key, data: {}, fetchedAt: new Date(0), triedAt: now, error },
      update: { triedAt: now, error },
    });
    return false;
  }
}

/** The worker's round: at most one list at a time, the one waiting the longest. */
export async function refreshDueFeeds(now = new Date()): Promise<FeedKey | null> {
  const rows = new Map((await db().feedCache.findMany()).map((r) => [r.key, r.triedAt.getTime()]));
  const due = FEED_KEYS.map((key) => ({
    key,
    late: now.getTime() - (rows.get(key) ?? 0) - EVERY[key],
  }))
    .filter((x) => x.late >= 0)
    .sort((a, b) => b.late - a.late)[0];
  if (!due) return null;
  await refreshFeed(due.key, now);
  return due.key;
}

/** "Buscar agora" */
export async function refreshNow(keys: FeedKey[], now = new Date()): Promise<boolean> {
  const rows = await db().feedCache.findMany({ where: { key: { in: keys } } });
  const recent = new Set(
    rows.filter((r) => now.getTime() - r.triedAt.getTime() < AGAIN && !r.error).map((r) => r.key),
  );
  const done = await Promise.all(
    keys.filter((k) => !recent.has(k)).map((k) => refreshFeed(k, now)),
  );
  return done.every(Boolean);
}

export async function readFeeds<K extends FeedKey>(
  keys: readonly K[],
): Promise<{ [P in K]: FeedView<P> }> {
  const rows = await db().feedCache.findMany({ where: { key: { in: [...keys] } } });
  const out = Object.fromEntries(
    keys.map((k) => [k, { data: null, at: null, failed: false }]),
  ) as unknown as { [P in K]: FeedView<P> };
  for (const r of rows) {
    if (!isKey(r.key)) continue;
    const has = r.fetchedAt.getTime() > 0;
    (out as Record<string, FeedView<FeedKey>>)[r.key] = {
      data: has ? (r.data as unknown as FeedMap[FeedKey]) : null,
      at: has ? r.fetchedAt.toISOString() : null,
      failed: !!r.error,
    };
  }
  return out;
}
