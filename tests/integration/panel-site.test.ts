/**
 * The rest of Site (2026-12-24, docs/phase-6 §92): what a moderator may see, the site's health,
 * the orders' search and sheet, the history's filters, giving a badge, the pause's words.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { GET as auditRoute } from '@/app/api/v1/admin/audit/route';
import { POST as giveRoute } from '@/app/api/v1/admin/badges/[id]/give/route';
import { GET as healthRoute } from '@/app/api/v1/admin/health/route';
import { GET as ordersExportRoute } from '@/app/api/v1/admin/orders/export/route';
import { GET as ordersRoute } from '@/app/api/v1/admin/orders/route';
import { GET as personalRoute } from '@/app/api/v1/admin/personal/[kind]/route';
import { GET as settingsRoute, PUT as settingsPutRoute } from '@/app/api/v1/admin/settings/route';
import { PUT as teamRoute } from '@/app/api/v1/admin/team-access/route';
import type { HealthItem } from '@/server/admin/health';
import { audit } from '@/server/audit/audit';
import { teamActivity } from '@/server/audit/viewer';
import { createBadge } from '@/server/badges/badges';
import { ordersCsv } from '@/server/checkout/admin';
import { db } from '@/server/db';
import { clearCatalog, makeAsset } from '../support/catalog';
import { as, hit, paidMovie, type Who } from '../support/live';

beforeEach(async () => {
  await clearCatalog();
  await db().appSetting.deleteMany({
    where: { key: { in: ['team.access', 'orders.closedText'] } },
  });
});

const put = (who: Who, body: unknown) =>
  hit(teamRoute, 'PUT', '/api/v1/admin/team-access', { who, body });
const orders = (who: Who, q = '') =>
  hit(ordersRoute, 'GET', `/api/v1/admin/orders${q ? `?q=${encodeURIComponent(q)}` : ''}`, { who });

describe('"Quem pode o quê"', () => {
  it('only the Streamer and the Desenvolvedor change it, and only for a moderator', async () => {
    const mod = await as('MODERATOR');
    const st = await as('STREAMER');
    const body = { userId: mod.user.id, place: 'financeiro', level: 'none' };
    expect((await put(mod, body)).res.status).toBe(404);
    expect((await put(await as('SUPER_MODERATOR'), body)).res.status).toBe(200);
    expect((await put(st, { ...body, userId: st.user.id })).res.status).toBe(404);
    const stale = await as('STREAMER', { authTime: new Date(Date.now() - 3_600_000) });
    expect((await put(stale, body)).json.code).toBe('STEP_UP_REQUIRED');
    const log = await db().auditLog.findFirstOrThrow({
      where: { action: 'team.access', targetId: mod.user.id },
    });
    expect(log.metadata).toEqual({ place: 'financeiro', level: 'none' });
  });

  it('the server holds it: hidden is 404, "Só vê" only reads, the own life stays', async () => {
    const mod = await as('MODERATOR');
    const other = await as('MODERATOR');
    const st = await as('STREAMER');
    expect((await orders(mod)).res.status).toBe(200);
    await put(st, { userId: mod.user.id, place: 'financeiro', level: 'none' });
    expect((await orders(mod)).res.status).toBe(404);
    expect((await orders(other)).res.status).toBe(200);

    await put(st, { userId: mod.user.id, place: 'site', level: 'view' });
    const settings = '/api/v1/admin/settings';
    expect((await hit(settingsRoute, 'GET', settings, { who: mod })).res.status).toBe(200);
    const w = await hit(settingsPutRoute, 'PUT', settings, {
      who: mod,
      body: { ordersOpen: false },
    });
    expect([w.res.status, w.json.code]).toEqual([403, 'VIEW_ONLY']);
    const own = await hit(personalRoute, 'GET', '/api/v1/admin/personal/task', {
      who: mod,
      params: { kind: 'task' },
    });
    expect(own.res.status).toBe(200);

    // back to everything leaves no trace in the setting
    await put(st, { userId: mod.user.id, place: 'financeiro', level: 'edit' });
    const r = await put(st, { userId: mod.user.id, place: 'site', level: 'edit' });
    const team = r.json.team as { id: string; access: unknown }[];
    expect(team.find((m) => m.id === mod.user.id)!.access).toEqual({});
    const row = await db().appSetting.findUniqueOrThrow({ where: { key: 'team.access' } });
    expect(row.value).toEqual({});
  });

  it('two changes at once: none is lost in silence', async () => {
    const mod = await as('MODERATOR');
    const st = await as('STREAMER');
    const places = ['agenda', 'live', 'catalogo', 'comunidade'];
    await put(st, { userId: mod.user.id, place: 'redes', level: 'view' });
    const r = await Promise.all(
      places.map((place) => put(st, { userId: mod.user.id, place, level: 'view' })),
    );
    const row = await db().appSetting.findUniqueOrThrow({ where: { key: 'team.access' } });
    const kept = Object.keys((row.value as Record<string, object>)[mod.user.id]!);
    expect(r.every((x) => [200, 409].includes(x.res.status))).toBe(true);
    expect(kept.sort()).toEqual(
      ['redes', ...places.filter((_, i) => r[i]!.res.status === 200)].sort(),
    );
  });

  it('a table nobody can read closes the door for moderators, not for the streamer', async () => {
    await db().appSetting.create({ data: { key: 'team.access', value: { x: { site: 'tudo' } } } });
    expect((await orders(await as('MODERATOR'))).res.status).toBe(500);
    expect((await orders(await as('STREAMER'))).res.status).toBe(200);
  });
});

describe('"Saúde do site"', () => {
  it('says how each part is in words, with no address or key', async () => {
    const r = await hit(healthRoute, 'GET', '/api/v1/admin/health', { who: await as('MODERATOR') });
    expect(r.res.status).toBe(200);
    const list = r.json.health as HealthItem[];
    expect(list.find((h) => h.id === 'banco')!.note).toMatch(/^Respondeu em/);
    expect(list.find((h) => h.id === 'memoria')!.note).toMatch(/^Respondeu em/);
    expect(JSON.stringify(list)).not.toMatch(/postgres|redis|127\.0|localhost|[\w-]{40}/);
  });
});

describe('Pedidos', () => {
  it('finds by code, title and person; the sheet has no e-mail and no formula', async () => {
    const buyer = await as('USER');
    const { order } = await paidMovie({ user: buyer.user, title: '=Maré Alta' });
    const mod = await as('MODERATOR');
    const find = async (q: string) =>
      ((await orders(mod, q)).json.orders as { id: string }[]).map((x) => x.id);
    expect(await find(order.publicCode.toLowerCase())).toEqual([order.id]);
    expect(await find('maré')).toEqual([order.id]);
    expect(await find(`@${buyer.user.username}`)).toEqual([order.id]);
    expect(await find('nada disso')).toEqual([]);

    const month = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' })
      .format(new Date())
      .slice(0, 7);
    const { csv } = await ordersCsv(month);
    expect(csv).toContain(order.publicCode);
    expect(csv).toContain("'=Maré Alta");
    expect(csv).not.toContain(buyer.user.email);
    const r = await hit(ordersExportRoute, 'GET', `/api/v1/admin/orders/export?month=${month}`, {
      who: mod,
    });
    expect(r.res.status).toBe(200);
    expect(r.res.headers.get('content-type')).toMatch(/^text\/csv/);
    expect(
      await db().auditLog.count({ where: { action: 'orders.export', actorId: mod.user.id } }),
    ).toBe(1);
  });
});

describe('Histórico', () => {
  it('filters by area and person, with the name behind the id', async () => {
    const mod = await as('MODERATOR');
    const target = await as('USER');
    await audit({
      action: 'badge.give',
      actor: mod.user,
      requestId: null,
      targetType: 'User',
      targetId: target.user.id,
      metadata: { badgeId: '00000000-0000-7000-8000-000000000000' },
    });
    const page = async (q: string) =>
      (
        await hit(auditRoute, 'GET', `/api/v1/admin/audit?actor=${mod.user.id}${q}`, {
          who: mod,
        })
      ).json.entries as { action: string; about: string | null }[];
    expect(await page('&area=comunidade')).toMatchObject([
      { action: 'badge.give', about: `@${target.user.username}` },
    ]);
    expect(await page('&area=financeiro')).toEqual([]);
    expect((await teamActivity(1))[0]).toMatchObject({
      who: mod.user.username,
      did: 'deu um emblema',
      about: `@${target.user.username}`,
    });
  });
});

describe('"Dar a uma pessoa"', () => {
  it('gives an open badge once, within its limit, and says who gave it', async () => {
    const mod = await as('MODERATOR');
    const a = await as('USER');
    const b = await as('USER');
    const art = await makeAsset('BADGE');
    const { id } = await createBadge(
      { actor: mod.user, requestId: null },
      {
        name: 'Natal',
        description: '',
        assetId: art.id,
        startsAt: new Date(Date.now() - 3_600_000).toISOString(),
        endsAt: new Date(Date.now() + 3_600_000).toISOString(),
        maxClaims: 1,
      },
    );
    const give = (username: string) =>
      hit(giveRoute, 'POST', `/api/v1/admin/badges/${id}/give`, {
        who: mod,
        params: { id },
        body: { username },
      });
    expect((await give('@ninguem_mesmo')).res.status).toBe(422);
    expect((await give(`@${a.user.username!.toUpperCase()}`)).json).toEqual({
      username: a.user.username,
    });
    expect((await give(b.user.username!)).res.status).toBe(409);
    expect(
      await db().badgeClaim.findMany({ where: { badgeId: id }, select: { userId: true } }),
    ).toEqual([{ userId: a.user.id }]);
    const log = await db().auditLog.findFirstOrThrow({
      where: { action: 'badge.give', targetId: a.user.id },
    });
    expect(log).toMatchObject({ actorId: mod.user.id, metadata: { badgeId: id } });
  });
});

describe('the pause', () => {
  it('keeps the streamer’s own words, as plain text', async () => {
    const st = await as('STREAMER');
    const save = async (body: unknown) =>
      hit(settingsPutRoute, 'PUT', '/api/v1/admin/settings', { who: st, body });
    const r = await save({ ordersOpen: false, closedText: '  Voltamos em janeiro.\n ' });
    expect(r.json.settings).toEqual({ ordersOpen: false, closedText: 'Voltamos em janeiro.' });
    // an empty one goes back to the usual words
    const back = await save({ ordersOpen: true, closedText: '' });
    expect(back.json.settings).toMatchObject({
      ordersOpen: true,
      closedText: expect.stringContaining('pausados'),
    });
    expect((await save({ ordersOpen: true, closedText: 'x'.repeat(141) })).res.status).toBe(422);
  });
});
