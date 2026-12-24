/**
 * Admin › Hoje and the quick search (2026-12-19, "navegação nova"): campaigns about to pause count
 * as waiting, the next live and the Fila show, and the search finds titles and people.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { listCampaigns } from '@/server/admin/campaigns';
import { opsCounts } from '@/server/admin/counts';
import { adminSearch } from '@/server/admin/search';
import { todayOverview } from '@/server/admin/today';
import { db } from '@/server/db';
import { clearCatalog } from '../support/catalog';
import { liveMovie } from '../support/checkout';
import { makeUser } from '../support/db';
import { makeSession } from '../support/live';

const DAY = 86_400_000;

async function campaignFor(daysLeft: number, raised = 500) {
  const movie = await liveMovie(100);
  const now = Date.now();
  const deadlineAt = new Date(now + daysLeft * DAY);
  await db().campaign.create({
    data: {
      itemId: movie.id,
      goalCents: 2_000,
      raisedCents: raised,
      remainingCents: 2_000 - raised,
      openedAt: new Date(Math.min(now, deadlineAt.getTime()) - 30 * DAY),
      deadlineAt,
    },
  });
  return movie;
}

beforeEach(async () => {
  await clearCatalog();
  await db().streamSession.deleteMany({});
});

describe('Financeiro › Vaquinhas', () => {
  it('lists the campaigns on the site, the closest deadline first, with their state', async () => {
    const far = await campaignFor(10, 1_500);
    const paused = await campaignFor(-1);
    const soon = await campaignFor(2);
    const funded = await campaignFor(20, 2_000);
    await db().campaign.update({
      where: { itemId: funded.id },
      data: { status: 'FUNDED', fundedAt: new Date() },
    });
    // off the site: not here
    const archived = await campaignFor(5);
    await db().catalogItem.update({
      where: { id: archived.id },
      data: { status: 'ARCHIVED', archivedAt: new Date(), slot: null },
    });

    const rows = await listCampaigns();
    expect(rows.map((r) => [r.itemId, r.state, r.soon])).toEqual([
      [paused.id, 'PAUSED', true],
      [soon.id, 'OPEN', true],
      [far.id, 'OPEN', false],
      [funded.id, 'FUNDED', false],
    ]);
    expect(rows[2]).toMatchObject({ raisedCents: 1_500, goalCents: 2_000, kind: 'MOVIE' });
  });
});

describe('Admin › Hoje', () => {
  it('counts campaigns that pause within 3 days or already paused, and lists them first to last', async () => {
    const soon = await campaignFor(2);
    const paused = await campaignFor(-1);
    await campaignFor(10); // far: not counted
    const counts = await opsCounts();
    expect(counts.campaigns).toBe(2);
    const o = await todayOverview(counts);
    expect(o.campaigns.map((c) => [c.itemId, c.paused, c.daysLeft])).toEqual([
      [paused.id, true, null],
      [soon.id, false, 1],
    ]);
    expect(o.campaigns[1]).toMatchObject({ raisedCents: 500, goalCents: 2_000, kind: 'MOVIE' });
  });

  it('shows the live that is on, else the next planned one, with its booked time', async () => {
    expect((await todayOverview(await opsCounts())).session).toBeNull();
    const later = await makeSession({ inHours: 48, capacity: 180 });
    await makeSession({ inHours: 24, capacity: 120 });
    let o = await todayOverview(await opsCounts());
    expect(o.session).toMatchObject({ status: 'PLANNED', capacityMinutes: 120, entries: [] });
    await db().streamSession.update({
      where: { id: later.id },
      data: { status: 'LIVE', startedAt: new Date() },
    });
    o = await todayOverview(await opsCounts());
    expect(o.session).toMatchObject({ id: later.id, status: 'LIVE', capacityMinutes: 180 });
    expect(o.waiting).toEqual({ count: 0, oldestDays: null });
  });
});

describe('quick search', () => {
  it('finds titles by name (original title too) and people by @username', async () => {
    const movie = await liveMovie(100);
    await db().catalogItem.update({
      where: { id: movie.id },
      data: { title: 'Fallout Especial', originalTitle: 'Fallout Special' },
    });
    const who = `fall${Date.now().toString(36)}`;
    await makeUser({ username: who });

    const r = await adminSearch('fall');
    expect(r.titles.map((t) => t.id)).toEqual([movie.id]);
    expect(r.people.map((p) => p.username)).toContain(who);

    const people = await adminSearch(`@${who}`);
    expect(people.titles).toEqual([]);
    expect(people.people).toEqual([expect.objectContaining({ username: who, role: 'USER' })]);
    expect((await adminSearch('special')).titles.map((t) => t.id)).toEqual([movie.id]);
  });
});
