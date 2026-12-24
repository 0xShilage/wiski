import 'server-only';
import { z } from 'zod';
import { addDays, diffDays, today as dayOf } from '@/lib/panel/days';
import type { ItemFormat } from '@/lib/social/options';
import { getEnv } from '../../env';
import { ask, dig, NetworkError, refused, slug, type Answer } from './http';
import type { Item, Network, Tokens } from './types';

/**
 * Instagram API with Instagram Login (2026-12-24): a professional account (Criador or Empresa) and
 * a Meta app where that account is a tester; no review is needed for an account of one's own. The
 * access token lasts 60 days and renews itself, so nobody connects twice while the site runs.
 */
const API = 'graph.instagram.com';
const V = 'v25.0';
const SCOPES = ['instagram_business_basic', 'instagram_business_manage_insights'];
const DAY = 86_400_000;
/** The first reading brings four weeks of views, one call a day. */
const FIRST_DAYS = 28;
const POSTS = 50;

const app = () => {
  const { INSTAGRAM_APP_ID: id, INSTAGRAM_APP_SECRET: secret } = getEnv();
  return id && secret && /^\d{5,20}$/.test(id) && /^[\w-]{16,128}$/.test(secret)
    ? { id, secret }
    : null;
};

function good({ status, body }: Answer): unknown {
  if (status < 400) return body;
  const code = dig(body, 'error', 'code');
  // 190: the token ended or was taken back; 4, 17, 32, 613: too many calls; 10, 200…299: permission
  if (code === 190) throw new NetworkError('renovar', '190');
  if (code === 4 || code === 17 || code === 32 || code === 613) {
    throw new NetworkError('limite', String(code));
  }
  if (code === 10 || (typeof code === 'number' && code >= 200 && code <= 299)) {
    throw new NetworkError('permissao', String(code));
  }
  throw refused(status === 401 || status === 403 ? 400 : status, slug(code));
}

const get = async (path: string, access: string, query: Record<string, string> = {}) =>
  good(await ask(API, `/${V}${path}`, { query: { ...query, access_token: access } }));

const long = z.object({
  access_token: z.string().min(20).max(2048),
  expires_in: z.number().positive(),
});
const kept = (raw: unknown, now: Date): Tokens => {
  const t = long.safeParse(raw);
  if (!t.success) throw new NetworkError('falha', 'token answer');
  return { access: t.data.access_token, until: now.getTime() + t.data.expires_in * 1000 };
};

const me = z.object({
  user_id: z.union([z.string(), z.number()]).transform(String),
  username: z.string().min(1).max(60),
  followers_count: z.int().min(0).optional(),
});
async function profile(access: string) {
  const r = me.safeParse(await get('/me', access, { fields: 'user_id,username,followers_count' }));
  if (!r.success) throw new NetworkError('falha', 'profile answer');
  const { user_id, username, followers_count } = r.data;
  return {
    account: {
      id: user_id,
      handle: `@${username}`,
      url: `https://www.instagram.com/${encodeURIComponent(username)}/`,
    },
    followers: followers_count ?? null,
  };
}

const media = z.object({
  data: z.array(
    z.object({
      id: z.string().regex(/^\d{1,40}$/),
      caption: z.string().optional(),
      media_type: z.string().optional(),
      media_product_type: z.string().optional(),
      permalink: z.url({ protocol: /^https$/ }).optional(),
      timestamp: z.string(),
      like_count: z.int().min(0).optional(),
      comments_count: z.int().min(0).optional(),
    }),
  ),
});
const formatOf = (type?: string, product?: string): ItemFormat =>
  product === 'REELS' || type === 'VIDEO'
    ? 'curto'
    : type === 'CAROUSEL_ALBUM'
      ? 'carrossel'
      : 'imagem';

/** `{data: [{name, values: [{value}]}]}` for a post, `{…total_value: {value}}` for the account */
export function insight(raw: unknown, name: string): number | null {
  const rows = dig(raw, 'data');
  const row = Array.isArray(rows) ? rows.find((r) => dig(r, 'name') === name) : null;
  const v = dig(row, 'total_value', 'value') ?? dig(row, 'values', 0, 'value');
  return typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : null;
}

export const instagram: Network = {
  id: 'instagram',
  configured: () => app() !== null,
  login: {
    page: ({ state, redirectUri }) => {
      const url = new URL('https://www.instagram.com/oauth/authorize');
      url.search = new URLSearchParams({
        client_id: app()!.id,
        redirect_uri: redirectUri,
        response_type: 'code',
        scope: SCOPES.join(','),
        state,
      }).toString();
      return url;
    },
    exchange: async ({ code, redirectUri, now }) => {
      const { id, secret } = app()!;
      const first = good(
        await ask('api.instagram.com', '/oauth/access_token', {
          form: {
            client_id: id,
            client_secret: secret,
            grant_type: 'authorization_code',
            redirect_uri: redirectUri,
            code: code.replace(/#_$/, ''),
          },
        }),
      );
      // the documentation shows it inside `data`, older answers have it at the top
      const row = dig(first, 'data', 0) ?? first;
      const access = dig(row, 'access_token');
      if (typeof access !== 'string') throw new NetworkError('falha', 'token answer');
      const given = dig(row, 'permissions');
      const list = Array.isArray(given) ? given.map(String) : String(given ?? '').split(',');
      if (given && !SCOPES.every((s) => list.some((g) => g.trim() === s))) return null;
      return kept(
        good(
          await ask(API, '/access_token', {
            query: { grant_type: 'ig_exchange_token', client_secret: secret, access_token: access },
          }),
        ),
        now,
      );
    },
    // Instagram Login has no call for it: the person takes it back in the app's settings
    revoke: () => Promise.resolve(),
  },
  renew: async (tokens, now) => {
    if (!tokens || tokens.until <= now.getTime()) throw new NetworkError('renovar', 'ended');
    // renewed once a week or so, long before its 60 days
    if (tokens.until - now.getTime() > 52 * DAY) return tokens;
    try {
      return kept(
        good(
          await ask(API, '/refresh_access_token', {
            query: { grant_type: 'ig_refresh_token', access_token: tokens.access },
          }),
        ),
        now,
      );
    } catch (err) {
      // the one we have still works for weeks: read with it, and try again next time
      if (err instanceof NetworkError && err.code === 'renovar') throw err;
      return tokens;
    }
  },
  who: async (tokens) => (await profile(tokens.access)).account,
  read: async ({ tokens, today, since, fresh }) => {
    const { account, followers } = await profile(tokens.access);
    const list = media.safeParse(
      await get('/me/media', tokens.access, {
        fields:
          'id,caption,media_type,media_product_type,permalink,timestamp,like_count,comments_count',
        limit: String(POSTS),
      }),
    );
    if (!list.success) throw new NetworkError('falha', 'media answer');
    const items: Item[] = [];
    for (const m of list.data.data) {
      const publishedAt = new Date(m.timestamp);
      if (!m.permalink || Number.isNaN(publishedAt.getTime())) continue;
      const item: Item = {
        id: m.id,
        text: m.caption ?? '',
        url: m.permalink,
        format: formatOf(m.media_type, m.media_product_type),
        publishedAt,
        likes: m.like_count ?? null,
        comments: m.comments_count ?? null,
      };
      if (!fresh(m.id, publishedAt)) {
        try {
          const raw = await get(`/${m.id}/insights`, tokens.access, { metric: 'views,shares' });
          item.views = insight(raw, 'views');
          item.shares = insight(raw, 'shares');
        } catch (err) {
          // a post from before the account was professional has no numbers; the others go on
          if (!(err instanceof NetworkError) || err.code !== 'falha') throw err;
        }
      }
      items.push(item);
    }
    // each day by itself; the last three again, since a day can take 48 h to close
    const back = since ? Math.min(diffDays(dayOf(since), today) + 2, FIRST_DAYS) : FIRST_DAYS;
    const views: { day: string; views: number }[] = [];
    for (let i = back; i >= 0; i--) {
      const day = addDays(today, -i);
      const from = Date.parse(`${day}T00:00:00-03:00`) / 1000;
      const raw = await get('/me/insights', tokens.access, {
        metric: 'views',
        period: 'day',
        metric_type: 'total_value',
        since: String(from),
        until: String(from + 86_399),
      });
      const n = insight(raw, 'views');
      if (n !== null) views.push({ day, views: n });
    }
    return { account, followers, views, items };
  },
};
