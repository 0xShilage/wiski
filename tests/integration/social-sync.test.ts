/**
 * "Redes sociais" reads its own numbers (2026-12-24, docs/phase-6 §93): connecting an account, the
 * hourly reading of each network against recorded answer shapes, the calendar's post that goes up
 * by itself, and what happens when a network fails or takes the permission back.
 */
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/server/db';
import { resetEnvCache } from '@/server/env';
import {
  beginConnect,
  completeConnect,
  connectByKey,
  disconnect,
  openTokens,
} from '@/server/social/accounts';
import { seconds } from '@/server/social/networks/youtube';
import { readNumbers } from '@/server/social/numbers';
import { createSocial, readSocial } from '@/server/social/store';
import { countViewers, nameOf, syncAccount, syncDue } from '@/server/social/sync';
import type { NetworkId } from '@/lib/social/options';
import { makeUser, withAdmin } from '../support/db';

const KEYS = {
  INSTAGRAM_APP_ID: '123456789012345',
  INSTAGRAM_APP_SECRET: 'a'.repeat(32),
  TIKTOK_CLIENT_KEY: 'test-client-key',
  TIKTOK_CLIENT_SECRET: 'b'.repeat(32),
  TWITCH_CLIENT_ID: 'c'.repeat(30),
  TWITCH_CLIENT_SECRET: 'd'.repeat(30),
  GOOGLE_CLIENT_ID: '123-test.apps.googleusercontent.com',
  GOOGLE_CLIENT_SECRET: 'not-a-real-secret-0000',
};
const HOUR = 3_600_000;
/** 15:00 in São Paulo */
const T0 = new Date('2026-12-24T18:00:00Z');
const later = (h: number) => new Date(T0.getTime() + h * HOUR);

beforeEach(async () => {
  await db().socialItem.deleteMany({});
  await db().socialDay.deleteMany({});
  await db().socialAccount.deleteMany({});
  await db().panelRecord.deleteMany({});
  Object.assign(process.env, KEYS);
  resetEnvCache();
});
afterEach(() => {
  vi.unstubAllGlobals();
  for (const k of Object.keys(KEYS)) delete process.env[k];
  resetEnvCache();
});

type Call = { method: string; url: URL; body: string; auth: string | null };
type Answers = Record<string, unknown>;
/** Each answer by the end of the address's path; what is missing answers 404. */
function web(answers: Answers): Call[] {
  const calls: Call[] = [];
  vi.stubGlobal('fetch', (input: string | URL, init: RequestInit = {}) => {
    const url = new URL(String(input));
    const headers = new Headers(init.headers);
    calls.push({
      method: init.method ?? 'GET',
      url,
      body: init.body ? String(init.body) : '',
      auth: headers.get('authorization'),
    });
    const key = Object.keys(answers)
      .filter((k) => url.pathname.endsWith(k))
      .sort((a, b) => b.length - a.length)[0];
    const value = key ? answers[key] : undefined;
    const made = typeof value === 'function' ? (value as (u: URL) => unknown)(url) : value;
    if (made instanceof Response) return Promise.resolve(made);
    return Promise.resolve(
      made === undefined ? Response.json({}, { status: 404 }) : Response.json(made),
    );
  });
  return calls;
}
async function connect(network: NetworkId, now = T0) {
  const actor = await makeUser({ role: 'SUPER_MODERATOR' });
  const begun = (await beginConnect(network, actor.id))!;
  const params = new URLSearchParams({ state: begun.url.searchParams.get('state')!, code: 'abc' });
  const failed = await completeConnect(
    network,
    { actor, requestId: null },
    params,
    begun.cookie,
    now,
  );
  return { actor, url: begun.url, cookie: begun.cookie, params, failed };
}
const account = (network: NetworkId) =>
  db().socialAccount.findUniqueOrThrow({ where: { network } });
const sync = async (network: NetworkId, now: Date) => syncAccount(await account(network), now);
const day = async (network: NetworkId, d: string) =>
  (await readNumbers(later(24))).days.find((x) => x.network === network && x.day === d);

// ── answers in each network's own shape ──
const ttVideo = (id: string, views: number, createdAt: Date, text = `Vídeo ${id}`) => ({
  id,
  title: '',
  video_description: text,
  create_time: Math.floor(createdAt.getTime() / 1000),
  view_count: views,
  like_count: 10,
  comment_count: 2,
  share_count: 1,
});
const tiktok = (videos: unknown[], followers = 1_000, openId = 'open-1'): Answers => ({
  '/v2/oauth/token/': {
    access_token: 'tt-access-secret',
    expires_in: 86_400,
    refresh_token: 'tt-refresh-secret',
    refresh_expires_in: 31_536_000,
    scope: 'user.info.basic,user.info.profile,user.info.stats,video.list',
  },
  '/v2/user/info/': {
    data: { user: { open_id: openId, username: 'iarawiski', follower_count: followers } },
    error: { code: 'ok', message: '' },
  },
  '/v2/video/list/': { data: { videos, cursor: 0, has_more: false }, error: { code: 'ok' } },
});

describe('connecting', () => {
  it('keeps the permission encrypted, says who did it, and gives it back', async () => {
    const calls = web({ ...tiktok([]), '/v2/oauth/revoke/': {} });
    const { url, actor, failed } = await connect('tiktok');
    expect(failed).toBeNull();
    expect(url.origin + url.pathname).toBe('https://www.tiktok.com/v2/auth/authorize/');
    expect(url.searchParams.get('redirect_uri')).toMatch(/\/api\/auth\/social\/tiktok\/callback$/);
    const row = await account('tiktok');
    expect(row).toMatchObject({ handle: '@iarawiski', accountId: 'open-1', on: true });
    expect(Buffer.from(row.tokens!).toString('latin1')).not.toMatch(/tt-(access|refresh)/);
    // a row copied to another network doesn't open
    expect(openTokens(row)?.refresh).toBe('tt-refresh-secret');
    expect(openTokens({ ...row, network: 'instagram' })).toBeNull();
    // the pages get no key and no reason
    expect(JSON.stringify(await readNumbers(T0))).not.toMatch(/secret|token/);

    expect(await disconnect('tiktok', { actor, requestId: null })).toBe(true);
    expect(calls.at(-1)!.url.pathname).toBe('/v2/oauth/revoke/');
    expect(await account('tiktok')).toMatchObject({ on: false, tokens: null });
    const log = await db().auditLog.findMany({
      where: { targetType: 'SocialAccount' },
      orderBy: { id: 'desc' },
      take: 2,
    });
    expect(log.map((l) => [l.action, l.metadata])).toEqual([
      ['social.disconnect', { network: 'tiktok' }],
      ['social.connect', { network: 'tiktok' }],
    ]);
  });

  it('someone else’s answer, another network’s, a refusal or half a permission connect nothing', async () => {
    web(tiktok([]));
    const a = await makeUser({ role: 'STREAMER' });
    const b = await makeUser({ role: 'SUPER_MODERATOR' });
    const { url, cookie } = (await beginConnect('tiktok', a.id))!;
    const params = new URLSearchParams({ state: url.searchParams.get('state')!, code: 'abc' });
    const finish = (net: NetworkId, actor: typeof a, p = params, c: string | undefined = cookie) =>
      completeConnect(net, { actor, requestId: null }, p, c);
    expect(await finish('tiktok', b)).toBe('expirado');
    expect(await finish('youtube', a)).toBe('expirado');
    expect(await completeConnect('tiktok', { actor: a, requestId: null }, params, undefined)).toBe(
      'expirado',
    );
    const no = new URLSearchParams({ error: 'access_denied' });
    expect(await finish('tiktok', a, no)).toBe('cancelado');
    const half = tiktok([]);
    (half['/v2/oauth/token/'] as { scope: string }).scope = 'user.info.basic';
    web(half);
    expect(await finish('tiktok', a)).toBe('incompleto');
    expect(await db().socialAccount.count()).toBe(0);
  });

  it('without the app’s keys there is nothing to press', async () => {
    delete process.env.TIKTOK_CLIENT_SECRET;
    resetEnvCache();
    const u = await makeUser({ role: 'STREAMER' });
    expect(await beginConnect('tiktok', u.id)).toBeNull();
    const states = (await readNumbers()).accounts.map((a) => [a.network, a.state]);
    expect(states).toContainEqual(['tiktok', 'sem-app']);
    expect(states).toContainEqual(['instagram', 'desligada']);
  });

  it('another account starts from zero; the same one keeps its history', async () => {
    web(tiktok([ttVideo('1', 50, later(-48))]));
    await connect('tiktok');
    await sync('tiktok', T0);
    await connect('tiktok', later(1));
    expect(await db().socialItem.count()).toBe(1);
    expect((await account('tiktok')).syncedAt).not.toBeNull();
    web(tiktok([], 5, 'open-2'));
    await connect('tiktok', later(2));
    expect(await db().socialItem.count()).toBe(0);
    expect(await db().socialDay.count()).toBe(0);
    expect((await account('tiktok')).syncedAt).toBeNull();
  });
});

describe('TikTok', () => {
  it('the views of a day are what the videos gained between readings', async () => {
    const old = later(-72);
    web(tiktok([ttVideo('1', 500, old), ttVideo('2', 40, old)]));
    await connect('tiktok');
    expect(await sync('tiktok', T0)).toBe(true);
    // the first reading knows totals only: no views of the day, instead of a false 540
    expect(await day('tiktok', '2026-12-24')).toMatchObject({ followers: 1_000, views: null });

    // one gained 30, one lost some, one is new, and an old one shows up for the first time
    web(
      tiktok(
        [
          ttVideo('3', 25, later(0.5)),
          ttVideo('1', 530, old),
          ttVideo('2', 38, old),
          ttVideo('0', 9_000, later(-900)),
        ],
        1_012,
      ),
    );
    await sync('tiktok', later(1));
    expect(await day('tiktok', '2026-12-24')).toMatchObject({ followers: 1_012, views: 55 });
    web(tiktok([ttVideo('3', 35, later(0.5)), ttVideo('1', 530, old)]));
    await sync('tiktok', later(2));
    expect((await day('tiktok', '2026-12-24'))!.views).toBe(65);
    // number 2 was deleted there; number 0 is older than what this reading shows
    const items = (await readNumbers(later(2))).items;
    expect(items.map((i) => i.id)).toEqual(['3', '1', '0']);
    expect(items[0]).toMatchObject({
      title: 'Vídeo 3',
      url: 'https://www.tiktok.com/@iarawiski/video/3',
      views: 35,
      shares: 1,
    });
  });

  it('keeps the new refresh token that comes with a renewal', async () => {
    web(tiktok([]));
    await connect('tiktok');
    const next = tiktok([]);
    Object.assign(next['/v2/oauth/token/'] as object, { refresh_token: 'tt-refresh-2' });
    const calls = web(next);
    await sync('tiktok', later(24));
    expect(calls[0]!.body).toContain('refresh_token=tt-refresh-secret');
    expect(openTokens(await account('tiktok'))?.refresh).toBe('tt-refresh-2');
  });
});

describe('Instagram', () => {
  const media = {
    data: [
      {
        id: '1801',
        caption: '\nA mala azul que ninguém reclamou 😱\n#truecrime',
        media_type: 'VIDEO',
        media_product_type: 'REELS',
        permalink: 'https://www.instagram.com/reel/abc/',
        timestamp: '2026-12-24T12:30:00+0000',
        like_count: 90,
        comments_count: 8,
      },
      {
        id: '1700',
        media_type: 'CAROUSEL_ALBUM',
        media_product_type: 'FEED',
        permalink: 'https://www.instagram.com/p/def/',
        timestamp: '2025-01-10T12:00:00+0000',
      },
    ],
  };
  const answers = (): Answers => ({
    '/oauth/access_token': {
      data: [
        {
          access_token: 'ig-short-secret',
          user_id: 1,
          permissions: 'instagram_business_basic,instagram_business_manage_insights',
        },
      ],
    },
    '/access_token': { access_token: 'ig-long-secret-token', expires_in: 5_184_000 },
    '/refresh_access_token': { access_token: 'ig-renewed-secret-token', expires_in: 5_184_000 },
    '/me': { user_id: '17841400000000001', username: 'iarawiski', followers_count: 2_500 },
    '/me/media': media,
    '/1801/insights': {
      data: [
        { name: 'views', period: 'lifetime', values: [{ value: 1_234 }] },
        { name: 'shares', period: 'lifetime', values: [{ value: 12 }] },
      ],
    },
    // published before the account was professional
    '/1700/insights': () =>
      Response.json({ error: { code: 100, error_subcode: 2_108_006 } }, { status: 400 }),
    '/me/insights': (u: URL) => ({
      data: [
        {
          name: 'views',
          period: 'day',
          total_value: { value: u.searchParams.get('since') === '1798081200' ? 700 : 100 },
        },
      ],
    }),
  });

  it('four weeks of views at once, each post with its own, and the planned post goes up', async () => {
    const calls = web(answers());
    const { actor } = await connect('instagram');
    const planned = await createSocial({ actor, requestId: null }, 'post', {
      title: 'Mala',
      caption: 'A mala azul que ninguém reclamou #misterio',
      networks: ['instagram', 'tiktok'],
      stage: 'agendado',
      day: '2026-12-25',
      hook: 'Ela ficou 3 dias na esteira',
    });
    expect(await sync('instagram', T0)).toBe(true);
    const r = await readNumbers(T0);
    expect(r.accounts.find((a) => a.network === 'instagram')).toMatchObject({
      state: 'ligada',
      handle: '@iarawiski',
      url: 'https://www.instagram.com/iarawiski/',
    });
    const days = r.days.filter((d) => d.network === 'instagram');
    expect(days).toHaveLength(29);
    // 1798081200 = 2026-12-24T00:00 in São Paulo
    expect(days.at(-1)).toMatchObject({ day: '2026-12-24', followers: 2_500, views: 700 });
    expect(r.items).toMatchObject([
      {
        title: 'A mala azul que ninguém reclamou 😱',
        format: 'curto',
        views: 1_234,
        shares: 12,
        postId: planned.id,
        hook: true,
      },
    ]);
    expect((await db().socialItem.findMany()).find((i) => i.id === '1700')).toMatchObject({
      title: 'Sem legenda',
      format: 'carrossel',
      views: null,
    });
    // the day and the time it really went up (12:30 UTC)
    expect((await readSocial(['post'])).post[0]).toMatchObject({
      version: 2,
      data: { stage: 'publicado', day: '2026-12-24', time: '09:30', title: 'Mala' },
    });
    // the next hour reads the last days again, not the whole month
    calls.length = 0;
    await sync('instagram', later(1));
    expect(calls.filter((c) => c.url.pathname.endsWith('/me/insights'))).toHaveLength(3);
    expect((await readSocial(['post'])).post[0]!.version).toBe(2);
  });

  it('the token renews itself long before its 60 days, and an ended one asks for a person', async () => {
    web(answers());
    await connect('instagram');
    await sync('instagram', later(10 * 24));
    expect(openTokens(await account('instagram'))?.access).toBe('ig-renewed-secret-token');
    web({
      ...answers(),
      '/me': () => Response.json({ error: { code: 190, message: 'x' } }, { status: 400 }),
    });
    expect(await sync('instagram', later(10 * 24 + 1))).toBe(false);
    const states = (await readNumbers(later(10 * 24 + 1))).accounts;
    expect(states.find((a) => a.network === 'instagram')?.state).toBe('renovar');
    // what was read stays
    expect(await db().socialItem.count()).toBe(2);
  });
});

describe('YouTube', () => {
  const answers = (): Answers => ({
    '/token': {
      access_token: 'yt-access-secret',
      expires_in: 3_600,
      refresh_token: 'yt-refresh-secret',
      scope:
        'https://www.googleapis.com/auth/youtube.readonly https://www.googleapis.com/auth/yt-analytics.readonly',
    },
    '/youtube/v3/channels': {
      items: [
        {
          id: 'UCabc',
          snippet: { title: 'Iara', customUrl: '@iarawiski' },
          statistics: { subscriberCount: '320', hiddenSubscriberCount: false },
          contentDetails: { relatedPlaylists: { uploads: 'UUabc' } },
        },
      ],
    },
    '/youtube/v3/playlistItems': {
      items: ['short000001', 'long0000001', 'live0000001', 'hidden00001'].map((videoId) => ({
        contentDetails: { videoId },
      })),
    },
    '/youtube/v3/videos': {
      items: [
        ['short000001', 'PT58S', 'public'],
        ['long0000001', 'PT12M4S', 'public'],
        ['live0000001', 'PT3H2M', 'public'],
        ['hidden00001', 'PT5M', 'private'],
      ].map(([id, duration, privacyStatus]) => ({
        id,
        snippet: { title: id, publishedAt: '2026-12-20T15:00:00Z' },
        statistics: { viewCount: '1500', likeCount: '80' },
        contentDetails: { duration },
        status: { privacyStatus },
        ...(id === 'live0000001' ? { liveStreamingDetails: {} } : {}),
      })),
    },
    '/v2/reports': {
      rows: [
        ['2026-12-20', 40, 5, 1],
        ['2026-12-21', 60, 3, 0],
        ['2026-12-22', 10, 0, 2],
      ],
    },
  });

  it('the past comes with the first reading, counted back from today’s number', async () => {
    const calls = web(answers());
    const { url } = await connect('youtube');
    expect(url.searchParams.get('scope')).not.toContain('calendar');
    expect(await sync('youtube', T0)).toBe(true);
    const r = await readNumbers(T0);
    expect(r.days.map((d) => [d.day, d.followers, d.views])).toEqual([
      ['2026-12-20', 319, 40],
      ['2026-12-21', 322, 60],
      ['2026-12-22', 320, 10],
      ['2026-12-24', 320, null],
    ]);
    expect(Object.fromEntries(r.items.map((i) => [i.id, i.format]))).toEqual({
      short000001: 'curto',
      long0000001: 'longo',
      live0000001: 'live',
    });
    expect(calls.every((c) => !c.url.search.includes('secret'))).toBe(true);
  });

  it('reads a duration', () => {
    expect([seconds('PT1H2M3S'), seconds('PT58S'), seconds('P1DT1S'), seconds('x')]).toEqual([
      3_723, 58, 86_401, 0,
    ]);
  });
});

describe('Twitch', () => {
  const answers = (watching: number | null): Answers => ({
    '/oauth2/token': { access_token: 'tw-app-secret', expires_in: 5_000_000 },
    '/helix/users': { data: [{ id: '999', login: 'iarawiski', display_name: 'IaraWiski' }] },
    '/helix/channels/followers': { total: 4_321, data: [] },
    '/helix/videos': {
      data: [{ id: '55', title: 'Dark S2', created_at: '2026-12-23T23:00:00Z', view_count: 77 }],
    },
    '/helix/streams': { data: watching === null ? [] : [{ viewer_count: watching }] },
  });

  it('connects by itself once the server has the key, and counts who is watching', async () => {
    web(answers(null));
    expect(await syncDue(T0)).toBeNull(); // this round connected it…
    expect(await syncDue(T0)).toBe('twitch'); // …the next one reads it
    expect(await syncDue(later(0.5))).toBeNull();
    expect(await day('twitch', '2026-12-24')).toMatchObject({ followers: 4_321, views: null });
    expect(await countViewers(T0)).toBeNull();
    web(answers(100));
    await countViewers(T0);
    web(answers(60));
    await countViewers(T0);
    expect(await day('twitch', '2026-12-24')).toMatchObject({
      viewerSum: 160,
      viewerSamples: 2,
      viewerPeak: 100,
    });
  });

  it('taken off by hand, it stays off', async () => {
    web(answers(null));
    const actor = await makeUser({ role: 'STREAMER' });
    await connectByKey('twitch', { actor, requestId: null }, T0);
    await disconnect('twitch', { actor, requestId: null });
    expect(await syncDue(later(5))).toBeNull();
    expect((await account('twitch')).on).toBe(false);
    expect(await countViewers(later(5))).toBeNull();
  });
});

describe('the round', () => {
  it('a failure keeps the numbers, says no secret, and waits before the next try', async () => {
    web(tiktok([ttVideo('1', 500, later(-30))]));
    await connect('tiktok');
    await sync('tiktok', T0);
    delete process.env.TWITCH_CLIENT_ID;
    resetEnvCache();
    vi.stubGlobal('fetch', (u: URL) => Promise.reject(new Error(`could not reach ${u.href}`)));
    expect(await syncDue(later(1))).toBe('tiktok');
    const row = await account('tiktok');
    expect(row.error).toBe('falha: no answer');
    expect(await syncDue(later(1.1))).toBeNull();
    expect(await syncDue(later(1.3))).toBe('tiktok');
    const r = await readNumbers(later(1.3));
    expect(r.items).toHaveLength(1);
    expect(r.accounts.find((a) => a.network === 'tiktok')).toMatchObject({
      state: 'falha',
      at: T0.toISOString(),
    });
  });

  it('two workers at once: one reads', async () => {
    const calls = web(tiktok([]));
    await connect('tiktok');
    calls.length = 0;
    const row = await account('tiktok');
    const done = await Promise.all([syncAccount(row, T0), syncAccount(row, T0)]);
    expect(done.filter(Boolean)).toHaveLength(1);
    expect(calls.filter((c) => c.url.pathname.endsWith('/user/info/'))).toHaveLength(1);
  });

  it('a caption becomes a name of one line', () => {
    expect(nameOf('\n  \nUm\u202e caso\nsegunda linha')).toBe('Um  caso');
    expect([...nameOf('😱'.repeat(300))]).toHaveLength(100);
    expect(nameOf('')).toBe('Sem legenda');
  });
});

describe('the database', () => {
  it('refuses a plain token, an unsafe address, a negative number and an unknown network', async () => {
    const run = (sql: string) => withAdmin((c) => c.query(sql));
    const acc = (network: string, url: string, tokens: string) =>
      run(
        `INSERT INTO "SocialAccount" (network, "accountId", handle, url, tokens, "connectedAt")
         VALUES ('${network}', 'x', 'x', '${url}', '${tokens}'::bytea, now())`,
      );
    await expect(acc('tiktok', 'https://x.com', 'short')).rejects.toThrow(/check constraint/);
    await expect(acc('tiktok', 'http://x.com', 'x'.repeat(40))).rejects.toThrow(/check constraint/);
    await expect(acc('orkut', 'https://x.com', 'x'.repeat(40))).rejects.toThrow(/check constraint/);
    await expect(
      run(`INSERT INTO "SocialDay" (network, day, followers) VALUES ('tiktok', '2026-12-24', -1)`),
    ).rejects.toThrow(/check constraint/);
  });

  it('numbers and goals typed before become history', async () => {
    const add = (kind: string, data: object, at: string) =>
      db().panelRecord.create({
        data: { id: crypto.randomUUID(), kind, data, createdAt: new Date(at) },
      });
    const metric = { network: 'tiktok', day: '2026-12-20', views: null };
    await add('metric', { ...metric, followers: 90 }, '2026-12-20T10:00:00Z');
    await add('metric', { ...metric, followers: 95 }, '2026-12-20T11:00:00Z');
    const acc = { network: 'tiktok', handle: '@x', url: 'https://x.com' };
    await add('account', { ...acc, goal: 5_000 }, '2026-12-20T10:00:00Z');
    await add('account', { ...acc, network: 'twitch', goal: null }, '2026-12-20T10:00:00Z');
    await add(
      'post',
      { title: 'Antigo', views: 10, likes: 1, comments: 0 },
      '2026-12-20T10:00:00Z',
    );
    const sql = readFileSync(
      'prisma/migrations/20261225120100_social_accounts_constraints/migration.sql',
      'utf8',
    );
    await withAdmin((c) => c.query(sql.slice(sql.indexOf('INSERT INTO'))));
    expect((await readNumbers(T0)).days).toMatchObject([
      { network: 'tiktok', day: '2026-12-20', followers: 95 },
    ]);
    const { goal, post } = await readSocial(['goal', 'post']);
    expect(goal.map((g) => g.data)).toEqual([{ network: 'tiktok', goal: 5_000 }]);
    // an old post still opens, without the typed numbers
    expect(post[0]!.data).not.toHaveProperty('views');
  });
});
