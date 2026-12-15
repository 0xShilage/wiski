/**
 * 2026-12-15, Iara's report on Medo da Chuva, Fallout and Gatos de Rua (docs/phase-6/README.md §70):
 * - "Marcar como assistido" on a movie booked on another live recorded it as watched on that live
 *   (Medo da Chuva on a 22 Nov live nobody started), with its minutes still booked there;
 * - on a series whose campaign is still open (the second Fallout) it ended in an error (the
 *   database's camp_funded check);
 * - a live nobody started or cancelled dropped out of the agenda after three days with what was
 *   booked on it (Fallout's T1 · E8 on 23 Nov), and cancelling it kept titles watched "on" it.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { POST as cancelRoute } from '@/app/api/v1/admin/sessions/[id]/cancel/route';
import { POST as scheduleRoute } from '@/app/api/v1/admin/schedule/route';
import { POST as watchedRoute } from '@/app/api/v1/admin/catalog/items/[id]/watched/route';
import { POST as unwatchedRoute } from '@/app/api/v1/admin/catalog/items/[id]/unwatched/route';
import { db } from '@/server/db';
import { sessionsWithEntries } from '@/server/live/schedule';
import { clearCatalog, makeItem } from '../support/catalog';
import { makeUser } from '../support/db';
import {
  as,
  fundedCampaign,
  hit,
  makeSession,
  paidMovie,
  resetSlots,
  type Who,
} from '../support/live';

beforeEach(async () => {
  vi.stubGlobal('fetch', async () => Response.json({ success: true }));
  await clearCatalog();
  await db().streamSession.deleteMany({});
  resetSlots();
});

const order = (id: string) => db().order.findUniqueOrThrow({ where: { id } });
const session = (id: string) => db().streamSession.findUniqueOrThrow({ where: { id } });
const markWatched = (who: Who, id: string) =>
  hit(watchedRoute, 'POST', '', { who, params: { id } });

async function bookedMovie(mod: Who, sessionId: string, runtime = 109) {
  const m = await paidMovie({ runtime });
  const r = await hit(scheduleRoute, 'POST', '/api/v1/admin/schedule', {
    who: mod,
    body: {
      action: 'add',
      target: { kind: 'ORDER', id: m.order.id, expectedVersion: 0 },
      sessionId,
    },
  });
  expect(r.res.status).toBe(200);
  return m;
}

describe('"Marcar como assistido" on a movie booked on another live', () => {
  it('with no live on: watched on no live, and the live it was booked on frees its minutes', async () => {
    const mod = await as('MODERATOR');
    const planned = await makeSession({ inHours: -24 * 23 }); // like the 22 Nov live
    const { item, order: o } = await bookedMovie(mod, planned.id);
    expect((await session(planned.id)).bookedMinutes).toBe(109);

    expect((await markWatched(mod, item.id)).res.status).toBe(200);
    expect(await order(o.id)).toMatchObject({
      status: 'COMPLETED',
      sessionId: null,
      scheduledAt: null,
    });
    expect((await session(planned.id)).bookedMinutes).toBe(0);
    const w = await db().watchEvent.findFirstOrThrow({ where: { itemId: item.id } });
    expect(w).toMatchObject({ sessionId: null, orderId: o.id });
    // so no live shows it as "Assistido"
    const [s] = await sessionsWithEntries({ from: new Date(0), take: 5 });
    expect(s!.entries).toEqual([]);
  });

  it('with a live on: it is recorded on that live', async () => {
    const mod = await as('MODERATOR');
    const later = await makeSession({ inHours: 48 });
    const live = await makeSession({ status: 'LIVE', inHours: -1 });
    const { item, order: o } = await bookedMovie(mod, later.id, 90);

    expect((await markWatched(mod, item.id)).res.status).toBe(200);
    expect(await order(o.id)).toMatchObject({ status: 'COMPLETED', sessionId: live.id });
    expect((await session(later.id)).bookedMinutes).toBe(0);
    expect((await session(live.id)).bookedMinutes).toBe(90);
    expect((await db().watchEvent.findFirstOrThrow({ where: { itemId: item.id } })).sessionId).toBe(
      live.id,
    );
  });

  it('a movie booked on the live that is on stays there', async () => {
    const mod = await as('MODERATOR');
    const live = await makeSession({ status: 'LIVE', inHours: -1 });
    const { item, order: o } = await bookedMovie(mod, live.id, 80);
    expect((await markWatched(mod, item.id)).res.status).toBe(200);
    expect(await order(o.id)).toMatchObject({ status: 'COMPLETED', sessionId: live.id });
    expect((await session(live.id)).bookedMinutes).toBe(80);
  });

  it('"Desmarcar assistido" frees the minutes of the live it was on', async () => {
    const mod = await as('MODERATOR');
    const live = await makeSession({ status: 'LIVE', inHours: -1 });
    const { item, order: o } = await bookedMovie(mod, live.id, 120);
    await markWatched(mod, item.id);
    const v = (await db().catalogItem.findUniqueOrThrow({ where: { id: item.id } })).version;
    const r = await hit(unwatchedRoute, 'POST', '', {
      who: mod,
      params: { id: item.id },
      body: { expectedVersion: v },
    });
    expect(r.res.status).toBe(200);
    expect(await order(o.id)).toMatchObject({ status: 'PAID', sessionId: null });
    expect((await session(live.id)).bookedMinutes).toBe(0);
  });
});

describe('a series', () => {
  it('with its campaign still open cannot be marked watched: a clear 409, not an error', async () => {
    const mod = await as('MODERATOR');
    const item = await makeItem({ kind: 'SERIES', status: 'ACTIVE', slot: 13 });
    const opener = await makeUser({ role: 'STREAMER' });
    await db().campaign.create({
      data: {
        itemId: item.id,
        goalCents: 8_000,
        remainingCents: 8_000,
        deadlineAt: new Date(Date.now() + 30 * 86_400_000),
        openedAt: new Date(Date.now() - 86_400_000),
        openedById: opener.id,
      },
    });
    const r = await markWatched(mod, item.id);
    expect(r.res.status).toBe(409);
    expect((r.json as { detail: string }).detail).toMatch(/ainda não atingiu a meta/);
    expect((await db().catalogItem.findUniqueOrThrow({ where: { id: item.id } })).status).toBe(
      'ACTIVE',
    );
  });

  it('with its goal reached leaves the Fila when marked watched, skipping parts left on old lives', async () => {
    const mod = await as('MODERATOR');
    const { item, campaign } = await fundedCampaign('SERIES');
    const stale = await makeSession({ inHours: -24 * 22 }); // the 23 Nov live
    await db().liveSegment.create({
      data: {
        sessionId: stale.id,
        kind: 'PART',
        campaignId: campaign.id,
        label: 'T1 · E8',
        seasonNumber: 1,
        episodeFrom: 8,
        episodeTo: 8,
        minutes: 60,
      },
    });
    expect((await markWatched(mod, item.id)).res.status).toBe(200);
    expect((await db().campaign.findUniqueOrThrow({ where: { id: campaign.id } })).status).toBe(
      'WATCHED',
    );
    expect(
      (await db().liveSegment.findFirstOrThrow({ where: { campaignId: campaign.id } })).status,
    ).toBe('SKIPPED');
  });
});

describe('a live nobody started or cancelled', () => {
  it('stays in the agenda however old, flagged, and only with staleBefore', async () => {
    const old = await makeSession({ inHours: -24 * 23 });
    const recent = await makeSession({ inHours: -2 });
    const soon = await makeSession({ inHours: 24 });
    const from = new Date(Date.now() - 3 * 86_400_000);
    const plain = await sessionsWithEntries({ from, take: 40 });
    expect(plain.map((s) => s.id)).toEqual([recent.id, soon.id]);
    const agenda = await sessionsWithEntries({ from, take: 40, staleBefore: new Date() });
    expect(agenda.map((s) => [s.id, s.stale])).toEqual([
      [old.id, true],
      [recent.id, false], // two hours late is not "never happened" yet
      [soon.id, false],
    ]);
  });

  it('cancelling it sends what was booked back to the Fila and keeps no watch history on it', async () => {
    const mod = await as('MODERATOR');
    const stale = await makeSession({ inHours: -24 * 23 });
    const waiting = await bookedMovie(mod, stale.id, 100);
    const watched = await bookedMovie(mod, stale.id, 109);
    // watched before this fix: COMPLETED while still on the planned live (Medo da Chuva)
    await db().order.update({
      where: { id: watched.order.id },
      data: { status: 'COMPLETED', completedAt: new Date(), version: { increment: 1 } },
    });
    await db().catalogItem.update({
      where: { id: watched.item.id },
      data: { status: 'WATCHED', watchedAt: new Date(), slot: null },
    });
    await db().watchEvent.create({
      data: {
        itemId: watched.item.id,
        orderId: watched.order.id,
        sessionId: stale.id,
        watchedAt: new Date(),
      },
    });

    const v = (await session(stale.id)).version;
    const r = await hit(cancelRoute, 'POST', '', {
      who: mod,
      params: { id: stale.id },
      body: { expectedVersion: v },
    });
    expect(r.res.status).toBe(200);
    expect(await order(waiting.order.id)).toMatchObject({ status: 'PAID', sessionId: null });
    expect(await order(watched.order.id)).toMatchObject({ status: 'COMPLETED', sessionId: null });
    expect(
      (await db().watchEvent.findFirstOrThrow({ where: { itemId: watched.item.id } })).sessionId,
    ).toBeNull();
    expect(await session(stale.id)).toMatchObject({ status: 'CANCELLED', bookedMinutes: 0 });
  });
});
