import 'server-only';
import type { Prisma, SocialAccount } from '@/generated/prisma/client';
import { today as dayOf, timeNow } from '@/lib/panel/days';
import { findPost } from '@/lib/social/match';
import type { NetworkId } from '@/lib/social/options';
import { audit } from '../audit/audit';
import { db } from '../db';
import { logger } from '../log';
import { canConnect, connectByKey, keepTokens, openTokens } from './accounts';
import { isNetwork, networks } from './networks';
import { NetworkError } from './networks/http';
import { watching } from './networks/twitch';
import type { Item, Reading } from './networks/types';
import { postOf, readSocial } from './store';

/**
 * The numbers of "Redes sociais" read themselves (2026-12-24, docs/phase-6 §93): the worker reads
 * each connected network once an hour, one at a time. A failure keeps every number already read and
 * says so; nobody types any.
 */
const MIN = 60_000;
const HOUR = 60 * MIN;
const EVERY = HOUR;
/** after a failure; a permission that ended is looked at once a day (only a person fixes it) */
const AGAIN = 15 * MIN;
const ENDED = 24 * HOUR;
/** a post older than this has its extra numbers read once a day */
const YOUNG = 14 * 24 * HOUR;
/** views gained after a longer silence belong to no single day */
const GAP = 36 * HOUR;

const date = (day: string) => new Date(`${day}T00:00:00Z`);

export function dueIn(a: SocialAccount, now: Date): number {
  if (!a.triedAt) return 0;
  const wait = !a.error ? EVERY : a.error.startsWith('renovar') ? ENDED : AGAIN;
  return a.triedAt.getTime() + wait - now.getTime();
}

let keyTry = 0;
/** The worker's round: the network that waits the longest, if any is due. */
export async function syncDue(now = new Date()): Promise<NetworkId | null> {
  const rows = await db().socialAccount.findMany();
  if (!rows.some((r) => r.network === 'twitch') && canConnect('twitch') && Date.now() >= keyTry) {
    keyTry = Date.now() + AGAIN;
    await connectByKey('twitch', { actor: null, requestId: null }, now).catch((err: unknown) =>
      logger.warn({ err: err instanceof Error ? err.message : 'unknown' }, 'twitch not connected'),
    );
    return null;
  }
  const next = rows
    .filter((r) => r.on && isNetwork(r.network) && canConnect(r.network))
    .map((r) => ({ r, wait: dueIn(r, now) }))
    .filter((x) => x.wait <= 0)
    .sort((a, b) => a.wait - b.wait)[0]?.r;
  if (!next) return null;
  await syncAccount(next, now);
  return next.network as NetworkId;
}

export async function syncAccount(a: SocialAccount, now = new Date()): Promise<boolean> {
  // one reader at a time: whoever moves triedAt first
  const mine = { network: a.network, on: true, connectedAt: a.connectedAt };
  const claim = await db().socialAccount.updateMany({
    where: { ...mine, triedAt: a.triedAt },
    data: { triedAt: now },
  });
  if (claim.count !== 1) return false;
  const network = networks[a.network as NetworkId];
  try {
    const have = openTokens(a);
    const tokens = await network.renew(have, now);
    if (tokens !== have) await keepTokens(a, tokens);
    const known = new Map(
      (
        await db().socialItem.findMany({
          where: { network: a.network, views: { not: null } },
          select: { id: true, readAt: true },
        })
      ).map((i) => [i.id, i.readAt.getTime()]),
    );
    const reading = await network.read({
      tokens,
      now,
      today: dayOf(now),
      since: a.syncedAt,
      fresh: (id, publishedAt) =>
        now.getTime() - publishedAt.getTime() > YOUNG &&
        // spread over the day, so an hour never brings all the old ones
        now.getTime() - (known.get(id) ?? 0) < 20 * HOUR + (Number(id.slice(-2)) % 8) * HOUR,
    });
    await keep(a, reading, !!network.countsGains, now);
    await linkPosts(a.network as NetworkId, reading.items);
    return true;
  } catch (err) {
    let error = err instanceof NetworkError ? err.message : 'falha: unexpected';
    const ownKey = !network.login && err instanceof NetworkError && err.code === 'renovar';
    // the app's own key was refused: the next try asks for a new one
    if (ownKey) error = 'falha: key refused';
    logger.warn(
      { network: a.network, err: err instanceof Error ? err.message : 'unknown' },
      'social numbers could not be read',
    );
    await db().socialAccount.updateMany({
      where: mine,
      data: { error, ...(ownKey ? { tokens: null } : {}) },
    });
    return false;
  }
}

/** The first line of the caption, as a name. */
export function nameOf(text: string): string {
  const line = text
    .split('\n')
    .map((l) => l.replace(/[\p{Cc}\p{Cf}]/gu, (c) => (c === '\u200d' ? c : ' ')).trim())
    .find((l) => l.length > 0);
  // by whole characters: half an emoji is not text
  return (line ? [...line].slice(0, 100).join('') : '') || 'Sem legenda';
}

async function keep(a: SocialAccount, r: Reading, countsGains: boolean, now: Date) {
  const network = a.network;
  const today = dayOf(now);
  await db().$transaction(
    async (t) => {
      // connected again or taken off while reading: this reading is nobody's
      const still = await t.socialAccount.updateMany({
        where: { network, on: true, connectedAt: a.connectedAt },
        data: {
          handle: r.account.handle.slice(0, 120),
          url: r.account.url,
          syncedAt: now,
          error: null,
        },
      });
      if (still.count !== 1) return;

      const old = new Map(
        (await t.socialItem.findMany({ where: { network } })).map((i) => [i.id, i]),
      );
      let gained = 0;
      for (const i of r.items) {
        const before = old.get(i.id);
        if (typeof i.views === 'number') {
          if (before) gained += Math.max(0, i.views - (before.views ?? i.views));
          // new since the last reading; an old post seen for the first time brings no news
          else if (a.syncedAt && i.publishedAt > a.syncedAt) gained += i.views;
        }
        const read = i.views === undefined && before ? before.readAt : now;
        const data = {
          title: nameOf(i.text),
          url: i.url,
          format: i.format,
          publishedAt: i.publishedAt,
          readAt: read,
          // Prisma leaves a field alone when it is undefined
          ...(i.views === undefined ? {} : { views: i.views }),
          ...(i.likes === undefined ? {} : { likes: i.likes }),
          ...(i.comments === undefined ? {} : { comments: i.comments }),
          ...(i.shares === undefined ? {} : { shares: i.shares }),
        };
        await t.socialItem.upsert({
          where: { network_id: { network, id: i.id } },
          create: { network, id: i.id, ...data },
          update: data,
        });
      }
      // gone from the network: only among the ones this reading would have shown
      if (r.items.length) {
        const oldest = new Date(Math.min(...r.items.map((i) => i.publishedAt.getTime())));
        await t.socialItem.deleteMany({
          where: {
            network,
            publishedAt: { gte: oldest },
            id: { notIn: r.items.map((i) => i.id) },
          },
        });
      }

      const set = async (day: string, data: { followers?: number; views?: number }) => {
        await t.socialDay.upsert({
          where: { network_day: { network, day: date(day) } },
          create: { network, day: date(day), ...data },
          update: data,
        });
      };
      if (r.past?.length) {
        const known = new Set(
          (
            await t.socialDay.findMany({
              where: { network, followers: { not: null } },
              select: { day: true },
            })
          ).map((d) => d.day.toISOString().slice(0, 10)),
        );
        for (const p of r.past) {
          if (!known.has(p.day)) await set(p.day, { followers: p.followers });
        }
      }
      for (const v of r.views ?? []) await set(v.day, { views: v.views });
      if (r.followers !== null) await set(today, { followers: r.followers });
      if (countsGains && a.syncedAt && now.getTime() - a.syncedAt.getTime() < GAP) {
        const row = await t.socialDay.findUnique({
          where: { network_day: { network, day: date(today) } },
        });
        await set(today, { views: (row?.views ?? 0) + gained });
      }
    },
    { timeout: 30_000 },
  );
}

/**
 * A post of the calendar that went up: it moves to "Publicado" by itself, on the day and at the
 * time it did, and its numbers follow it.
 */
async function linkPosts(network: NetworkId, items: Item[]): Promise<void> {
  const rows = await db().socialItem.findMany({
    where: { network },
    select: { id: true, postId: true },
  });
  const loose = new Set(rows.filter((r) => !r.postId).map((r) => r.id));
  const taken = new Set(rows.flatMap((r) => (r.postId ? [r.postId] : [])));
  if (!items.some((i) => loose.has(i.id))) return;
  const { post } = await readSocial(['post']);
  const open = post
    .filter((p) => p.data.networks.includes(network) && !taken.has(p.id))
    .map((p) => ({ id: p.id, ...p.data }));
  for (const i of items) {
    if (!loose.has(i.id)) continue;
    const day = dayOf(i.publishedAt);
    const found = findPost(open, i.text, day);
    if (!found) continue;
    open.splice(open.indexOf(found), 1);
    await db().$transaction(async (t) => {
      const row = await t.panelRecord.findUnique({ where: { id: found.id } });
      const data = row && postOf(row.data);
      if (!data) return;
      await t.socialItem.update({
        where: { network_id: { network, id: i.id } },
        data: { postId: found.id },
      });
      if (data.stage === 'publicado' && data.url) return;
      const next = {
        ...data,
        url: data.url ?? i.url,
        ...(data.stage === 'publicado'
          ? {}
          : { stage: 'publicado' as const, day, time: timeNow(i.publishedAt) }),
      };
      const done = await t.panelRecord.updateMany({
        where: { id: found.id, version: row.version },
        data: { data: next as Prisma.InputJsonValue, version: { increment: 1 } },
      });
      if (done.count === 1) {
        await audit(
          {
            action: 'social.update',
            actor: null,
            targetType: 'PanelRecord',
            targetId: found.id,
            metadata: { kind: 'post' },
          },
          t,
        );
      }
    });
  }
}

/** During a live, every 2 minutes: how many people are watching. */
export async function countViewers(now = new Date()): Promise<number | null> {
  if (!canConnect('twitch')) return null;
  const a = await db().socialAccount.findUnique({ where: { network: 'twitch' } });
  if (!a?.on) return null;
  const have = openTokens(a);
  const tokens = await networks.twitch.renew(have, now);
  if (tokens !== have) await keepTokens(a, tokens);
  const n = await watching(tokens, a.accountId);
  if (n === null) return null;
  const where = { network_day: { network: 'twitch', day: date(dayOf(now)) } };
  const row = await db().socialDay.findUnique({ where });
  const viewerPeak = Math.max(n, row?.viewerPeak ?? 0);
  await db().socialDay.upsert({
    where,
    create: { ...where.network_day, viewerSum: n, viewerSamples: 1, viewerPeak },
    update: { viewerSum: { increment: n }, viewerSamples: { increment: 1 }, viewerPeak },
  });
  return n;
}
