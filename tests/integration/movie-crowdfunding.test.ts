/**
 * Movies are crowdfunded (2026-12-18): a movie's campaign opens with its first contribution
 * (goal = its price in whole reais, 30 days), anyone chips in any whole-real amount, the goal makes
 * the movie SPONSORED and puts it in the Fila by the date it was hit, a passed deadline pauses it
 * like a series'. The single-payment checkout answers MOVIE_CROWDFUNDED. On the agenda a funded
 * movie is booked whole, with its runtime.
 */
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/server/db';
import { getPublic, listPublic } from '@/server/catalog/read';
import { extendCampaign } from '@/server/catalog/campaigns';
import { unmarkWatched } from '@/server/catalog/service';
import { totalGoal } from '@/server/goals/total';
import { complete, queue, schedule, unschedule } from '@/server/live/schedule';
import { titleQueueStatus } from '@/server/live/position';
import { syncPayment } from '@/server/payments/sync';
import { POST as sponsorshipsRoute } from '@/app/api/v1/sponsorships/route';
import { clearCatalog, makeItem } from '../support/catalog';
import {
  contribute,
  contributeToMovie,
  contributionBody,
  type Legal,
  liveMovie,
  movieBody,
  sponsor,
} from '../support/checkout';
import { makeUser } from '../support/db';
import { call, freshIp, req } from '../support/http';
import { makeSession } from '../support/live';
import { ensureLegal, type FakeMp, installFakeMp } from '../support/mercadopago';

let legal: Legal;
let mp: FakeMp;

beforeAll(async () => {
  await clearCatalog();
  legal = await ensureLegal();
});
beforeEach(async () => {
  mp = installFakeMp();
  await clearCatalog();
});

async function approve(publicCode: string) {
  const o = await db().order.findUniqueOrThrow({
    where: { publicCode },
    include: { payment: true },
  });
  mp.approve(Number(o.payment!.providerPaymentId));
  expect(await syncPayment(o.payment!.providerPaymentId!)).toBe('applied');
}

async function actor() {
  const u = await makeUser({ role: 'STREAMER' });
  return { actor: { id: u.id, role: u.role }, requestId: null };
}

/** A movie whose campaign two contributions funded (R$ 20 = 15 + 5). */
async function fundedMovie(runtime = 100) {
  const movie = await liveMovie(runtime);
  const a = await contributeToMovie(movie.id, contributionBody(1_500, legal), { ip: freshIp() });
  const b = await contributeToMovie(movie.id, contributionBody(500, legal), { ip: freshIp() });
  await approve(a.json.publicCode as string);
  await approve(b.json.publicCode as string);
  const campaign = await db().campaign.findUniqueOrThrow({ where: { itemId: movie.id } });
  return { movie, campaign };
}

describe('movie crowdfunding — checkout', () => {
  it('the single payment is closed: POST /api/v1/sponsorships answers MOVIE_CROWDFUNDED', async () => {
    const movie = await liveMovie(100);
    const res = await call(
      sponsorshipsRoute,
      req('POST', '/api/v1/sponsorships', {
        body: movieBody(movie.id, legal),
        headers: { 'idempotency-key': crypto.randomUUID(), 'x-turnstile-token': 'tok' },
      }),
    );
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ code: 'MOVIE_CROWDFUNDED' });
    expect(await db().order.count({ where: { itemId: movie.id } })).toBe(0);
  });

  it('nobody contributed yet: the public movie shows the campaign it would open', async () => {
    const movie = await liveMovie(140); // R$ 30
    await db().catalogItem.update({ where: { id: movie.id }, data: { manualPriceCents: 2_990 } });
    const pub = (await listPublic('MOVIE')).find((m) => m.id === movie.id)!;
    expect(pub.state).toBe('ACTIVE');
    expect(pub.campaign).toMatchObject({
      id: null,
      goalCents: 3_000, // R$ 29,90 rounded up to whole reais
      raisedCents: 0,
      remainingCents: 3_000,
      supporterCount: 0,
      state: 'OPEN',
    });
    expect(await db().campaign.count({ where: { itemId: movie.id } })).toBe(0);
  });

  it('the first contribution opens the campaign in the same transaction (goal = price, 30 days, no opener)', async () => {
    const movie = await liveMovie(100);
    const before = Date.now();
    const r = await contributeToMovie(movie.id, contributionBody(500, legal));
    expect(r.res.status).toBe(201);
    const c = await db().campaign.findUniqueOrThrow({ where: { itemId: movie.id } });
    expect(c).toMatchObject({
      goalCents: 2_000,
      reservedCents: 500,
      remainingCents: 1_500,
      raisedCents: 0,
      status: 'OPEN',
      openedById: null,
    });
    const days = (c.deadlineAt.getTime() - before) / 86_400_000;
    expect(days).toBeGreaterThan(29.99);
    expect(days).toBeLessThan(30.01);
    const order = await db().order.findUniqueOrThrow({
      where: { publicCode: r.json.publicCode as string },
    });
    expect(order).toMatchObject({
      kind: 'CONTRIBUTION',
      campaignId: c.id,
      itemId: movie.id,
      totalCents: 500,
      runtimeMinutes: null,
    });
    const open = await db().auditLog.findFirstOrThrow({
      where: { action: 'campaign.open', targetId: c.id },
    });
    expect(open.actorId).toBeNull();
    expect(open.metadata).toMatchObject({ goalCents: 2_000, formulaGoalCents: 2_000 });

    // the next one goes to the same campaign, through either route; the campaign stays one row
    expect((await contributeToMovie(movie.id, contributionBody(500, legal))).res.status).toBe(201);
    expect((await contribute(c.id, contributionBody(500, legal))).res.status).toBe(201);
    expect(await db().campaign.count({ where: { itemId: movie.id } })).toBe(1);
    expect(await db().campaign.findUniqueOrThrow({ where: { itemId: movie.id } })).toMatchObject({
      reservedCents: 1_500,
      remainingCents: 500,
    });
    expect(await db().auditLog.count({ where: { action: 'campaign.open', targetId: c.id } })).toBe(
      1,
    );
  });

  it('two first contributions at once share one campaign', async () => {
    const movie = await liveMovie(100);
    const rs = await Promise.all(
      Array.from({ length: 6 }, () =>
        contributeToMovie(movie.id, contributionBody(500, legal), { ip: freshIp() }),
      ),
    );
    expect(rs.filter((r) => r.res.status === 201)).toHaveLength(4);
    expect(
      rs.filter((r) => r.res.status === 409).every((r) => r.json.code === 'AMOUNT_ABOVE_REMAINING'),
    ).toBe(true);
    expect(await db().campaign.count({ where: { itemId: movie.id } })).toBe(1);
    const c = await db().campaign.findUniqueOrThrow({ where: { itemId: movie.id } });
    expect(await db().auditLog.count({ where: { action: 'campaign.open', targetId: c.id } })).toBe(
      1,
    );
  });

  it('rules: whole reais from R$ 5, never above the goal, only live movies; bad requests open nothing', async () => {
    const movie = await liveMovie(100);
    for (const amount of [499, 550]) {
      expect((await contributeToMovie(movie.id, contributionBody(amount, legal))).res.status).toBe(
        422,
      );
    }
    const over = await contributeToMovie(movie.id, contributionBody(2_100, legal));
    expect(over.json).toMatchObject({ code: 'AMOUNT_ABOVE_REMAINING', remainingCents: '2000' });
    expect(await db().campaign.count({ where: { itemId: movie.id } })).toBe(0);

    const series = await makeItem({ kind: 'SERIES', status: 'ACTIVE', slot: 1 });
    expect((await contributeToMovie(series.id, contributionBody(500, legal))).res.status).toBe(404);
    const draft = await makeItem({ kind: 'MOVIE', status: 'DRAFT' });
    expect((await contributeToMovie(draft.id, contributionBody(500, legal))).res.status).toBe(404);
  });

  it('a movie with a single-payment Pix still pending (from before) takes no contribution', async () => {
    const movie = await liveMovie(100);
    expect((await sponsor(movieBody(movie.id, legal))).res.status).toBe(201);
    const r = await contributeToMovie(movie.id, contributionBody(500, legal));
    expect(r.json.code).toBe('CAMPAIGN_CLOSED');
    expect(await db().campaign.count({ where: { itemId: movie.id } })).toBe(0);
  });

  it('reaching the goal makes the movie SPONSORED and puts it in the Fila by the date it was hit', async () => {
    const { movie, campaign } = await fundedMovie(100);
    expect(campaign).toMatchObject({ status: 'FUNDED', raisedCents: 2_000, supporterCount: 2 });
    expect(campaign.fundedAt).not.toBeNull();
    expect((await db().catalogItem.findUniqueOrThrow({ where: { id: movie.id } })).status).toBe(
      'SPONSORED',
    );
    const entry = (await queue()).find((e) => e.item?.id === movie.id)!;
    expect(entry).toMatchObject({
      kind: 'CAMPAIGN',
      id: campaign.id,
      runtimeMinutes: 100,
      tier: null,
      since: campaign.fundedAt!.toISOString(),
    });
    const pub = (await getPublic('MOVIE', movie.slug))!;
    expect(pub.state).toBe('SPONSORED');
    expect(pub.campaign).toMatchObject({ id: campaign.id, state: 'FUNDED' });
    expect(await titleQueueStatus({ id: movie.id, kind: 'MOVIE' })).not.toBeNull();
    // the total goal counts what the campaign raised
    const t = await totalGoal();
    expect(t.kinds.find((k) => k.kind === 'MOVIE')).toMatchObject({ titles: 1, funded: 1 });
    // and nobody can contribute any more
    const late = await contributeToMovie(movie.id, contributionBody(500, legal));
    expect(late.json.code).toBe('CAMPAIGN_CLOSED');
  });

  it('a passed deadline pauses it like a series; extending opens it again', async () => {
    const movie = await liveMovie(100);
    await contributeToMovie(movie.id, contributionBody(500, legal));
    await db().campaign.update({
      where: { itemId: movie.id },
      data: {
        openedAt: new Date(Date.now() - 2 * 86_400_000),
        deadlineAt: new Date(Date.now() - 1000),
      },
    });
    expect((await listPublic('MOVIE')).find((m) => m.id === movie.id)).toMatchObject({
      state: 'PAUSED',
      campaign: { state: 'PAUSED' },
    });
    const paused = await contributeToMovie(movie.id, contributionBody(500, legal));
    expect(paused.json.code).toBe('CAMPAIGN_CLOSED');
    await extendCampaign(await actor(), movie.id, 7);
    expect((await contributeToMovie(movie.id, contributionBody(500, legal))).res.status).toBe(201);
  });
});

describe('movie crowdfunding — agenda', () => {
  it('a funded movie is booked whole with its runtime, and leaves the session with it', async () => {
    const { campaign } = await fundedMovie(120);
    const ctx = await actor();
    const s = await makeSession({ capacity: 200 });
    await schedule(
      ctx,
      { kind: 'CAMPAIGN', id: campaign.id, expectedVersion: campaign.version },
      s.id,
    );
    expect(
      (await db().streamSession.findUniqueOrThrow({ where: { id: s.id } })).bookedMinutes,
    ).toBe(120);
    let c = await db().campaign.findUniqueOrThrow({ where: { id: campaign.id } });
    expect(c).toMatchObject({ status: 'SCHEDULED', sessionId: s.id });
    expect((await queue()).some((e) => e.id === campaign.id)).toBe(false);

    await unschedule(ctx, { kind: 'CAMPAIGN', id: c.id, expectedVersion: c.version });
    expect(
      (await db().streamSession.findUniqueOrThrow({ where: { id: s.id } })).bookedMinutes,
    ).toBe(0);
    c = await db().campaign.findUniqueOrThrow({ where: { id: campaign.id } });
    expect(c.status).toBe('FUNDED');

    // a session without room for its runtime refuses it
    const small = await makeSession({ capacity: 90 });
    await expect(
      schedule(ctx, { kind: 'CAMPAIGN', id: c.id, expectedVersion: c.version }, small.id),
    ).rejects.toMatchObject({ code: 'SESSION_FULL' });
  });

  it('"Concluído" on the live watches it; "Desmarcar assistido" puts it back in the Fila as SPONSORED', async () => {
    const { movie, campaign } = await fundedMovie(110);
    const ctx = await actor();
    const s = await makeSession({ status: 'LIVE', inHours: 0 });
    await schedule(
      ctx,
      { kind: 'CAMPAIGN', id: campaign.id, expectedVersion: campaign.version },
      s.id,
    );
    let c = await db().campaign.findUniqueOrThrow({ where: { id: campaign.id } });
    await complete(ctx, { kind: 'CAMPAIGN', id: c.id, expectedVersion: c.version });
    c = await db().campaign.findUniqueOrThrow({ where: { id: campaign.id } });
    expect(c).toMatchObject({ status: 'WATCHED', sessionId: s.id });
    const watched = await db().catalogItem.findUniqueOrThrow({ where: { id: movie.id } });
    expect(watched.status).toBe('WATCHED');
    expect(await db().watchEvent.count({ where: { itemId: movie.id, sessionId: s.id } })).toBe(1);
    expect(
      (await db().streamSession.findUniqueOrThrow({ where: { id: s.id } })).bookedMinutes,
    ).toBe(110);

    await unmarkWatched(ctx, movie.id, watched.version);
    expect((await db().catalogItem.findUniqueOrThrow({ where: { id: movie.id } })).status).toBe(
      'SPONSORED',
    );
    expect(await db().campaign.findUniqueOrThrow({ where: { id: campaign.id } })).toMatchObject({
      status: 'FUNDED',
      sessionId: null,
    });
    expect(
      (await db().streamSession.findUniqueOrThrow({ where: { id: s.id } })).bookedMinutes,
    ).toBe(0);
    expect((await queue()).some((e) => e.id === campaign.id)).toBe(true);
  });
});
