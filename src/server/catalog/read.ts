import 'server-only';
import type { Prisma } from '@/generated/prisma/client';
import type { ItemKind } from '@/generated/prisma/enums';
import type { PublicItem, PublicState } from '@/lib/catalog/types';
import { LIVE_STATUSES, PUBLIC_STATUSES, QUEUE_STATUSES } from '@/lib/catalog/kinds';
import {
  DEFAULT_CAMPAIGN_DAYS,
  movieGoalCents,
  moviePriceCents,
  movieListPriceCents,
} from '@/lib/catalog/pricing';
import { pictureFrom, type Picture } from '@/lib/media';
import { ensureAccent } from '../media/accent';
import { ensurePalette } from '../media/palette';
import { matchesSearch, searchTerms } from '@/lib/search';
import { db } from '../db';
import { campaignState, formulaGoal } from './campaigns';
import { offStreamBlock, openOrderCount } from './offstream';
import { missingForPublish } from './service';
import type { TrailPart } from '@/lib/trail';
import { publicCached } from '@/server/cache/public';

export type { PublicCampaign, PublicItem, PublicState } from '@/lib/catalog/types';

/** Read models for the public pages/API and for the dashboard. Never exposes internal ids of
 *  users, order data, or anything the visitor shouldn't see. */

const mediaSelect = { select: { width: true, height: true, variants: true, lqip: true } } as const;
/** the detail page also needs the poster's accent (and its id, to fill it in once) */
const posterSelect = {
  select: {
    id: true,
    accent: true,
    palette: true,
    width: true,
    height: true,
    variants: true,
    lqip: true,
  },
} as const;
const SPONSOR_ORDER_STATUSES = ['PAID', 'SCHEDULED', 'WATCHING', 'COMPLETED'] as const;

const publicInclude = {
  poster: mediaSelect,
  backdrop: mediaSelect,
  logo: mediaSelect,
  campaign: true,
  franchiseEntries: { orderBy: { position: 'asc' } },
  orders: {
    where: { kind: 'MOVIE', status: { in: [...SPONSOR_ORDER_STATUSES] } },
    take: 1,
    select: {
      showSponsorName: true,
      guestDisplayName: true,
      displayNameStatus: true,
      user: { select: { username: true } },
    },
  },
} satisfies Prisma.CatalogItemInclude;

type PublicRow = Prisma.CatalogItemGetPayload<{ include: typeof publicInclude }>;

function sponsorName(row: PublicRow): string | null {
  const o = row.orders[0];
  if (!o || !o.showSponsorName) return null;
  if (o.user?.username) return `@${o.user.username}`;
  if (o.guestDisplayName && o.displayNameStatus === 'APPROVED') return o.guestDisplayName;
  return null;
}

/** How long a title counts as new after it goes live: the "Novo" tag. 30 days since 2026-12-21
 *  (a week before): movies are added in batches weeks apart, so the tag was almost never seen. */
export const NEW_FOR_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * A live movie nobody contributed to yet (2026-12-18, movies are crowdfunded): the campaign its
 * first contribution opens — goal = its price, nothing raised, 30 days from that moment.
 */
function movieCampaignToBe(row: PublicRow, now: Date): PublicItem['campaign'] {
  const goalCents = movieGoalCents(row.runtimeMinutes, row.manualPriceCents);
  return {
    id: null,
    goalCents,
    raisedCents: 0,
    remainingCents: goalCents,
    supporterCount: 0,
    deadlineAt: new Date(now.getTime() + DEFAULT_CAMPAIGN_DAYS * 86_400_000).toISOString(),
    extensions: 0,
    state: 'OPEN',
  };
}

function toPublic(row: PublicRow, now: Date): PublicItem {
  const campaign = row.campaign
    ? {
        id: row.campaign.id,
        goalCents: row.campaign.goalCents,
        raisedCents: row.campaign.raisedCents,
        remainingCents: row.campaign.remainingCents,
        supporterCount: row.campaign.supporterCount,
        deadlineAt: row.campaign.deadlineAt.toISOString(),
        extensions: row.campaign.extensions,
        state: campaignState(row.campaign, now),
      }
    : row.kind === 'MOVIE' && row.status === 'ACTIVE'
      ? movieCampaignToBe(row, now)
      : null;
  let state: PublicState =
    row.status === 'SPONSORED'
      ? 'SPONSORED'
      : row.status === 'FUNDED'
        ? 'FUNDED'
        : row.status === 'WATCHED' || row.status === 'ARCHIVED'
          ? 'WATCHED' // ARCHIVED is only read publicly when it was watched (reviews stay)
          : 'ACTIVE';
  if (state === 'ACTIVE' && row.reservedUntil && row.reservedUntil > now) state = 'RESERVED';
  if (state === 'ACTIVE' && campaign?.state === 'PAUSED') state = 'PAUSED';
  return {
    id: row.id,
    kind: row.kind,
    slug: row.slug,
    slot: row.slot,
    title: row.title,
    originalTitle: row.originalTitle,
    year: row.year,
    runtimeMinutes: row.runtimeMinutes,
    ageRating: row.ageRating,
    genres: row.genres,
    synopsis: row.synopsis,
    director: row.director,
    cast: row.cast,
    seasonsLabel: row.seasonsLabel,
    seasonCount: row.seasonCount,
    episodeCount: row.episodeCount,
    trailerYoutubeId: row.trailerYoutubeId,
    posterTitle: row.posterTitle,
    poster: pictureFrom(row.poster),
    accent: null,
    palette: [],
    backdrop: pictureFrom(row.backdrop),
    backdrops: row.backdrop ? [pictureFrom(row.backdrop)!] : [],
    logo: pictureFrom(row.logo),
    state,
    watchedAt: row.watchedAt?.toISOString() ?? null,
    offStream: row.offStream,
    isNew:
      !!row.publishedAt &&
      row.publishedAt <= now &&
      now.getTime() - row.publishedAt.getTime() < NEW_FOR_MS,
    parts: [],
    priceCents:
      row.kind === 'MOVIE' ? movieListPriceCents(row.runtimeMinutes, row.manualPriceCents) : null,
    manualPrice: row.kind === 'MOVIE' && row.manualPriceCents !== null,
    sponsorName: row.status === 'SPONSORED' ? sponsorName(row) : null,
    campaign,
    films: row.franchiseEntries.map(({ position, title, year, runtimeMinutes }) => ({
      position,
      title,
      year,
      runtimeMinutes,
    })),
  };
}

/** Live items of a kind in slot order (the carousel / campaign grid). */
async function listPublicFresh(kind: ItemKind, now = new Date()): Promise<PublicItem[]> {
  const rows = await db().catalogItem.findMany({
    where: { kind, status: { in: [...PUBLIC_STATUSES] } },
    orderBy: { slot: 'asc' },
    include: publicInclude,
  });
  return rows.map((r) => toPublic(r, now));
}

/** Detail page: live or already watched — also after the slot was replaced (ARCHIVED), so a
 *  watched title keeps its page and its reviews. */
async function getPublicFresh(kind: ItemKind, slug: string, now = new Date()) {
  const row = await db().catalogItem.findFirst({
    where: {
      kind,
      slug,
      OR: [
        { status: { in: [...PUBLIC_STATUSES, ...QUEUE_STATUSES, 'WATCHED'] } },
        { status: 'ARCHIVED', watchedAt: { not: null } },
      ],
    },
    include: {
      ...publicInclude,
      poster: posterSelect,
      // a movie's other backgrounds (2026-11-14), after the main one
      extraBackdrops: {
        orderBy: { position: 'asc' },
        select: { assetId: true, asset: mediaSelect },
      },
    },
  });
  if (!row) return null;
  // the ambient glow (2026-11-11): older posters get their colour the first time it's needed
  const [accent, palette] = row.poster
    ? await Promise.all([ensureAccent(row.poster), ensurePalette(row.poster)])
    : [null, []];
  const parts = row.kind === 'MOVIE' ? [] : await trailParts(row.id);
  const base = toPublic(row, now);
  const backdrops =
    row.kind === 'MOVIE' && row.backdrop
      ? [
          ...base.backdrops,
          ...row.extraBackdrops
            .filter((b) => b.assetId !== row.backdropId)
            .map((b) => pictureFrom(b.asset))
            .filter((p): p is Picture => p !== null),
        ]
      : base.backdrops;
  return { ...base, accent, palette, parts, backdrops };
}

/** Watched titles for Avaliações (newest first). */
async function listWatchedFresh(limit = 24, now = new Date()) {
  const rows = await db().catalogItem.findMany({
    where: { status: { in: ['WATCHED', 'ARCHIVED'] }, watchedAt: { not: null } },
    orderBy: { watchedAt: 'desc' },
    take: limit,
    include: publicInclude,
  });
  return rows.map((r) => ({ ...toPublic(r, now), watchedAt: r.watchedAt!.toISOString() }));
}

/**
 * Everything already watched (/assistidos, 2026-11-01), optionally one kind. Titles watched on
 * stream come first, newest first, then (2026-11-17) the ones Iara watched off stream ("fora da
 * live"), newest first; `offStream` true or false keeps only one group. With a search
 * (2026-11-03), the title and original title must contain every word, ignoring case and accents;
 * the whole history is searched (up to WATCHED_SEARCH_CAP rows) and the first `limit` matches
 * returned.
 */
const WATCHED_SEARCH_CAP = 2000;

async function watchedTitlesFresh(
  kind?: ItemKind,
  query?: string | null,
  limit = 120,
  now = new Date(),
  offStream?: boolean,
) {
  const terms = searchTerms(query);
  const rows = await db().catalogItem.findMany({
    where: {
      status: { in: ['WATCHED', 'ARCHIVED'] },
      watchedAt: { not: null },
      ...(kind ? { kind } : {}),
      ...(offStream === undefined ? {} : { offStream }),
    },
    orderBy: [{ offStream: 'asc' }, { watchedAt: 'desc' }, { id: 'asc' }],
    take: terms.length ? WATCHED_SEARCH_CAP : limit,
    include: publicInclude,
  });
  return rows
    .filter((r) => matchesSearch([r.title, r.originalTitle], terms))
    .slice(0, limit)
    .map((r) => ({ ...toPublic(r, now), watchedAt: r.watchedAt!.toISOString() }));
}

/**
 * Admin › Assistidos (2026-11-22): every watched title, newest first, with its tag ("Visto em
 * live" / "Visto fora da live") and version, to move it between the two. Filters: a tag, a kind,
 * a search (same rules as /assistidos). Counts per tag for the filter chips.
 */
export async function adminWatched(
  opts: {
    offStream?: boolean | undefined;
    kind?: ItemKind | undefined;
    query?: string | null;
    limit?: number;
  } = {},
  now = new Date(),
) {
  const terms = searchTerms(opts.query);
  const limit = opts.limit ?? 300;
  const base = {
    status: { in: ['WATCHED' as const, 'ARCHIVED' as const] },
    watchedAt: { not: null },
  };
  const [rows, counts] = await Promise.all([
    db().catalogItem.findMany({
      where: {
        ...base,
        ...(opts.kind ? { kind: opts.kind } : {}),
        ...(opts.offStream === undefined ? {} : { offStream: opts.offStream }),
      },
      orderBy: [{ watchedAt: 'desc' }, { id: 'asc' }],
      take: terms.length ? WATCHED_SEARCH_CAP : limit,
      include: publicInclude,
    }),
    db().catalogItem.groupBy({ by: ['offStream'], where: base, _count: { _all: true } }),
  ]);
  const count = (off: boolean) => counts.find((c) => c.offStream === off)?._count._all ?? 0;
  return {
    counts: { live: count(false), off: count(true) },
    items: rows
      .filter((r) => matchesSearch([r.title, r.originalTitle], terms))
      .slice(0, limit)
      .map((r) => {
        const p = toPublic(r, now);
        return {
          id: r.id,
          kind: r.kind,
          slug: r.slug,
          title: r.title,
          year: r.year,
          poster: p.poster,
          watchedAt: r.watchedAt!.toISOString(),
          offStream: r.offStream,
          version: r.version,
          archived: r.status === 'ARCHIVED',
        };
      }),
  };
}
export type AdminWatched = Awaited<ReturnType<typeof adminWatched>>;

export async function getPublicCampaign(id: string, now = new Date()) {
  const c = await db().campaign.findUnique({
    where: { id },
    include: { item: { select: { slug: true, kind: true, title: true, status: true } } },
  });
  if (!c || c.item.status === 'DRAFT' || c.item.status === 'ARCHIVED') return null;
  return {
    id: c.id,
    item: { slug: c.item.slug, kind: c.item.kind, title: c.item.title },
    goalCents: c.goalCents,
    raisedCents: c.raisedCents,
    remainingCents: c.remainingCents,
    supporterCount: c.supporterCount,
    deadlineAt: c.deadlineAt.toISOString(),
    extensions: c.extensions,
    state: campaignState(c, now),
  };
}

// ── dashboard ───────────────────────────────────────────────────────────────────

export async function adminCounts() {
  const rows = await db().catalogItem.groupBy({
    by: ['kind'],
    where: { status: { in: [...LIVE_STATUSES] } },
    _count: { _all: true },
  });
  const out: Record<ItemKind, number> = { MOVIE: 0, SERIES: 0, FRANCHISE: 0, ANIME: 0 };
  for (const r of rows) out[r.kind] = r._count._all;
  return out;
}

export type AdminListItem = Awaited<ReturnType<typeof listAdmin>>[number];

/**
 * Board + drafts for one kind, or every kind for the list. Archived titles come last: they can be
 * brought back (2026-12-31).
 */
export async function listAdmin(kind: ItemKind | null, now = new Date()) {
  const rows = await db().catalogItem.findMany({
    where: { ...(kind ? { kind } : {}) },
    orderBy: [
      { archivedAt: { sort: 'desc', nulls: 'first' } },
      { slot: 'asc' },
      { updatedAt: 'desc' },
    ],
    include: {
      poster: mediaSelect,
      campaign: true,
      _count: { select: { franchiseEntries: true } },
    },
    take: kind ? 400 : 800,
  });
  return rows.map((r) => ({
    id: r.id,
    kind: r.kind,
    slug: r.slug,
    status: r.status,
    slot: r.slot,
    title: r.title,
    version: r.version,
    year: r.year,
    seasonsLabel: r.seasonsLabel,
    /** what it still needs before it can go live */
    missing:
      r.status === 'WATCHED' || r.status === 'ARCHIVED'
        ? []
        : missingForPublish(r, r._count.franchiseEntries),
    updatedAt: r.updatedAt.toISOString(),
    reserved: !!r.reservedUntil && r.reservedUntil > now,
    /** a movie draft scheduled to go live on its own (2026-11-15) */
    publishAt: r.publishAt?.toISOString() ?? null,
    poster: pictureFrom(r.poster),
    campaign: r.campaign
      ? {
          state: campaignState(r.campaign, now),
          goalCents: r.campaign.goalCents,
          raisedCents: r.campaign.raisedCents,
          deadlineAt: r.campaign.deadlineAt.toISOString(),
        }
      : null,
  }));
}

export async function getAdmin(id: string, now = new Date()) {
  const row = await db().catalogItem.findUnique({
    where: { id },
    include: {
      poster: mediaSelect,
      backdrop: mediaSelect,
      logo: mediaSelect,
      extraBackdrops: {
        orderBy: { position: 'asc' },
        select: { assetId: true, asset: mediaSelect },
      },
      campaign: true,
      franchiseEntries: { orderBy: { position: 'asc' } },
      revisions: {
        orderBy: { version: 'desc' },
        take: 20,
        select: {
          version: true,
          note: true,
          createdAt: true,
          editor: { select: { username: true } },
        },
      },
    },
  });
  if (!row) return null;
  const entries = row.franchiseEntries.length;
  const openOrders = row.status === 'ACTIVE' && row.kind === 'MOVIE' ? await openOrderCount(id) : 0;
  return {
    id: row.id,
    kind: row.kind,
    slug: row.slug,
    status: row.status,
    slot: row.slot,
    version: row.version,
    updatedAt: row.updatedAt.toISOString(),
    publishedAt: row.publishedAt?.toISOString() ?? null,
    watchedAt: row.watchedAt?.toISOString() ?? null,
    reserved: !!row.reservedUntil && row.reservedUntil > now,
    /** "Agendar publicação" (2026-11-15): when it goes live on its own, and why the last try didn't */
    publishAt: row.publishAt?.toISOString() ?? null,
    publishError: row.publishError,
    /** "Já assistiu fora da live?": null when it can go straight to Assistidos, else why not */
    offStreamBlock: offStreamBlock(row, openOrders, now),
    fields: {
      title: row.title,
      originalTitle: row.originalTitle,
      year: row.year,
      runtimeMinutes: row.runtimeMinutes,
      ageRating: row.ageRating,
      genres: row.genres,
      synopsis: row.synopsis,
      director: row.director,
      cast: row.cast,
      seasonsLabel: row.seasonsLabel,
      seasonCount: row.seasonCount,
      episodeCount: row.episodeCount,
      trailerYoutubeId: row.trailerYoutubeId,
      posterId: row.posterId,
      backdropId: row.backdropId,
      extraBackdropIds: row.extraBackdrops.map((b) => b.assetId),
      logoId: row.logoId,
      posterTitle: row.posterTitle,
      manualPriceCents: row.manualPriceCents,
      franchiseEntries: row.franchiseEntries.map(({ title, year, runtimeMinutes }) => ({
        title,
        year,
        runtimeMinutes,
      })),
      wikidataId: row.wikidataId,
    },
    media: {
      poster: pictureFrom(row.poster),
      backdrop: pictureFrom(row.backdrop),
      extraBackdrops: row.extraBackdrops
        .map((b) => pictureFrom(b.asset))
        .filter((p): p is Picture => p !== null),
      logo: pictureFrom(row.logo),
    },
    priceCents:
      row.kind !== 'MOVIE'
        ? null
        : row.manualPriceCents !== null
          ? row.manualPriceCents
          : row.runtimeMinutes >= 1 && row.runtimeMinutes <= 360
            ? moviePriceCents(row.runtimeMinutes)
            : null,
    formulaGoalCents: await formulaGoal(row),
    missing: row.status === 'DRAFT' ? missingForPublish(row, entries) : [],
    campaign: row.campaign
      ? {
          id: row.campaign.id,
          state: campaignState(row.campaign, now),
          goalCents: row.campaign.goalCents,
          raisedCents: row.campaign.raisedCents,
          reservedCents: row.campaign.reservedCents,
          deadlineAt: row.campaign.deadlineAt.toISOString(),
          extensions: row.campaign.extensions,
        }
      : null,
    revisions: row.revisions.map((r) => ({
      version: r.version,
      note: r.note,
      createdAt: r.createdAt.toISOString(),
      editor: r.editor.username ? `@${r.editor.username}` : 'moderação',
    })),
  };
}

export type AdminItem = NonNullable<Awaited<ReturnType<typeof getAdmin>>>;

/**
 * Trilha da maratona (2026-11-13): a series', anime's or franchise's parts on the Agenda — done
 * ones in the order they were shown, then the ones still to come by their live's start. Skipped
 * parts (the live ended first) are left out: they are booked again.
 */
async function trailParts(itemId: string): Promise<TrailPart[]> {
  const rows = await db().liveSegment.findMany({
    where: { kind: 'PART', campaign: { itemId }, status: { in: ['DONE', 'PLAYING', 'SCHEDULED'] } },
    select: {
      label: true,
      status: true,
      doneAt: true,
      episodeFrom: true,
      episodeTo: true,
      franchisePosition: true,
      session: { select: { startsAt: true } },
    },
  });
  const when = (r: (typeof rows)[number]) =>
    (r.status === 'DONE' ? (r.doneAt ?? r.session.startsAt) : r.session.startsAt).getTime();
  return rows
    .sort((a, b) => Number(b.status === 'DONE') - Number(a.status === 'DONE') || when(a) - when(b))
    .map((r) => ({
      label: r.label,
      status: r.status as TrailPart['status'],
      at: (r.status === 'DONE'
        ? (r.doneAt ?? r.session.startsAt)
        : r.session.startsAt
      ).toISOString(),
      episodes:
        r.episodeFrom !== null && r.episodeTo !== null ? r.episodeTo - r.episodeFrom + 1 : null,
      franchisePosition: r.franchisePosition,
    }));
}

/** Read from memory for a few seconds (2026-12-19, src/server/cache/public.ts). */
export const listPublic = publicCached('catalog.listPublic', listPublicFresh);
export const getPublic = publicCached('catalog.getPublic', getPublicFresh);
export const listWatched = publicCached('catalog.listWatched', listWatchedFresh);
export const watchedTitles = publicCached('catalog.watchedTitles', watchedTitlesFresh);
