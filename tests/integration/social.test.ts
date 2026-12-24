/**
 * "Redes sociais" and the lists from outside (2026-12-24, docs/phase-6 §91): the team's records,
 * audited without their text; a source that fails never takes the last list away.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { dayOf, monthOf } from '@/lib/admin/month';
import { monthEvents } from '@/server/admin/month';
import { onSite } from '@/server/admin/trending';
import { db } from '@/server/db';
import { readFeeds, refreshDueFeeds, refreshFeed, refreshNow } from '@/server/feeds/feeds';
import { createSocial, deleteSocial, readSocial, updateSocial } from '@/server/social/store';
import { siteIdeas } from '@/server/social/site-ideas';
import { clearCatalog } from '../support/catalog';
import { liveMovie } from '../support/checkout';
import { makeUser, withAdmin } from '../support/db';

beforeEach(async () => {
  await db().panelRecord.deleteMany({});
  await db().feedCache.deleteMany({});
});
afterEach(() => vi.unstubAllGlobals());

const ctx = async () => ({ actor: await makeUser({ role: 'MODERATOR' }), requestId: null });

describe('the team’s records', () => {
  it('anyone of the team reads and changes them; the log has the kind, never the text', async () => {
    const a = await ctx();
    const b = await ctx();
    const post = await createSocial(a, 'post', { title: 'Segredo da semana', day: '2026-12-26' });
    await updateSocial(b, 'post', post.id, 1, { ...post.data, stage: 'gravar' });
    const [row] = (await readSocial(['post'])).post;
    expect(row).toMatchObject({
      version: 2,
      data: { title: 'Segredo da semana', stage: 'gravar' },
    });
    await deleteSocial(a, 'post', post.id);
    const log = await db().auditLog.findMany({
      where: { targetId: post.id },
      orderBy: { id: 'asc' },
    });
    expect(log.map((l) => l.action)).toEqual(['social.create', 'social.update', 'social.delete']);
    expect(log[0]!.metadata).toEqual({ kind: 'post' });
    expect(JSON.stringify(log.map((l) => l.metadata))).not.toContain('Segredo');
  });

  it('two people on the same post: the second is told, nothing is lost', async () => {
    const c = await ctx();
    const idea = await createSocial(c, 'idea', { title: 'Uma' });
    await updateSocial(c, 'idea', idea.id, 1, { title: 'Duas' });
    await expect(updateSocial(c, 'idea', idea.id, 1, { title: 'Três' })).rejects.toMatchObject({
      status: 409,
      code: 'RECORD_CHANGED',
    });
    // the id of another kind is not found
    await expect(deleteSocial(c, 'post', idea.id)).rejects.toMatchObject({ status: 404 });
  });

  it('refuses unknown fields and unsafe addresses', async () => {
    const c = await ctx();
    for (const bad of [
      { title: 'x', url: 'http://sem-s.com' },
      { title: '' },
      { title: 'x', outro: 1 },
      { title: 'x', stage: 'qualquer' },
    ]) {
      await expect(createSocial(c, 'post', bad)).rejects.toMatchObject({ status: 422 });
    }
  });

  it('a post with a day is on Agenda › Mês, beside the lives', async () => {
    const day = dayOf(new Date());
    await createSocial(await ctx(), 'post', { title: 'Corte da live', day, time: '19:00' });
    const events = await monthEvents(monthOf(day));
    expect(events.filter((e) => e.kind === 'post')).toMatchObject([
      { day, time: '19:00', title: 'Post: Corte da live', href: '/admin/calendario' },
    ]);
  });

  it('the database refuses what is not an object, or too big', async () => {
    const insert = (data: string) =>
      withAdmin((c) =>
        c.query(
          `INSERT INTO "PanelRecord" (id, kind, data, "updatedAt")
           VALUES (gen_random_uuid(), 'post', $1::jsonb, now())`,
          [data],
        ),
      );
    await expect(insert('[1]')).rejects.toThrow(/check constraint/);
    await expect(insert(JSON.stringify({ a: 'x'.repeat(70_000) }))).rejects.toThrow(
      /check constraint/,
    );
  });
});

describe('ideas the site gives', () => {
  it('a campaign that is close, and only while something is missing', async () => {
    await clearCatalog();
    const movie = await liveMovie(100);
    const campaign = {
      itemId: movie.id,
      goalCents: 3_000,
      raisedCents: 2_000,
      remainingCents: 1_000,
      openedAt: new Date(),
      deadlineAt: new Date(Date.now() + 10 * 86_400_000),
    };
    await db().campaign.create({ data: campaign });
    const ideas = await siteIdeas();
    expect(ideas.find((i) => i.id === `vaquinha:${movie.id}`)?.why).toContain('R$ 10');
  });
});

describe('lists from outside', () => {
  const TRENDS = `<rss><channel><item><title>tom hanks</title><ht:approx_traffic>500+</ht:approx_traffic></item></channel></rss>`;
  const answer = (make: () => Response) => {
    const calls: string[] = [];
    vi.stubGlobal('fetch', (u: URL) => {
      calls.push(String(u));
      return Promise.resolve(make());
    });
    return calls;
  };

  it('a failure keeps the last list, and says so', async () => {
    answer(() => new Response(TRENDS));
    expect(await refreshFeed('trends:BR')).toBe(true);
    answer(() => new Response('fora do ar', { status: 503 }));
    expect(await refreshFeed('trends:BR')).toBe(false);
    const f = (await readFeeds(['trends:BR', 'trends:US']))['trends:BR'];
    expect(f.data?.items[0]?.title).toBe('tom hanks');
    expect(f.failed).toBe(true);
    // never asked: nothing, and not a failure
    expect((await readFeeds(['trends:US']))['trends:US']).toEqual({
      data: null,
      at: null,
      failed: false,
    });
  });

  it('a first try that fails shows nothing instead of an empty list', async () => {
    answer(() => new Response('', { status: 500 }));
    await refreshFeed('trends:US');
    const f = (await readFeeds(['trends:US']))['trends:US'];
    expect(f).toEqual({ data: null, at: null, failed: true });
  });

  it('the worker reads one list a round and leaves the fresh ones alone', async () => {
    answer(() => new Response('', { status: 500 }));
    const now = new Date();
    const read = [];
    for (let i = 0; i < 7; i++) read.push(await refreshDueFeeds(now));
    expect(new Set(read).size).toBe(7);
    expect(await refreshDueFeeds(now)).toBeNull();
    expect(await refreshDueFeeds(new Date(now.getTime() + 31 * 60_000))).toBe('cases');
  });

  it('"Buscar agora" twice in a row asks the source once', async () => {
    const calls = answer(() => new Response(TRENDS));
    await refreshNow(['trends:BR']);
    await refreshNow(['trends:BR']);
    expect(calls).toHaveLength(1);
  });

  it('Análises: a title is found on the site by either name, whatever the accents', async () => {
    await clearCatalog();
    const movie = await liveMovie(100);
    await db().catalogItem.update({
      where: { id: movie.id },
      data: { title: 'Código Preto', originalTitle: 'Black Bag' },
    });
    const r = await onSite(['codigo preto', 'Black Bag', 'Código Preto (filme)', 'Outro']);
    expect(Object.keys(r)).toEqual(['codigo preto', 'Black Bag', 'Código Preto (filme)']);
    expect(r['Black Bag']!.href).toBe(`/admin/catalogo?tipo=filmes&item=${movie.id}`);
  });
});
