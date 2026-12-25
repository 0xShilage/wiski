import 'server-only';
import { z } from 'zod';
import { getEnv } from '../../env';
import { ask, dig, NetworkError, refused, slug, type Answer } from './http';
import type { Item, Network, Tokens } from './types';

/**
 * TikTok's Login Kit and Display API (2026-12-24). The app can stay in its Sandbox, with the
 * account as a target user. TikTok tells only the total of each video, so the views of a day are
 * what the videos gained between readings. The access token lasts a day; the refresh token a year,
 * and each renewal can bring a new one, which replaces the old.
 */
const API = 'open.tiktokapis.com';
const SCOPES = ['user.info.basic', 'user.info.profile', 'user.info.stats', 'video.list'];
const PAGES = 5;

const app = () => {
  const { TIKTOK_CLIENT_KEY: key, TIKTOK_CLIENT_SECRET: secret } = getEnv();
  return key && secret && /^[\w-]{8,64}$/.test(key) && /^[\w-]{16,128}$/.test(secret)
    ? { key, secret }
    : null;
};

const token = z.object({
  access_token: z.string().min(10).max(2048),
  expires_in: z.number().positive(),
  refresh_token: z.string().min(10).max(2048),
  refresh_expires_in: z.number().positive(),
  scope: z.string().default(''),
});
async function askToken(form: Record<string, string>, now: Date) {
  const { key, secret } = app()!;
  const { status, body } = await ask(API, '/v2/oauth/token/', {
    form: { client_key: key, client_secret: secret, ...form },
  });
  const t = token.safeParse(body);
  if (t.success) {
    const tokens: Tokens = {
      access: t.data.access_token,
      until: now.getTime() + t.data.expires_in * 1000,
      refresh: t.data.refresh_token,
      renewBy: now.getTime() + t.data.refresh_expires_in * 1000,
    };
    return { tokens, scope: t.data.scope.split(',').map((s) => s.trim()) };
  }
  // an error can come with status 200
  const error = slug(dig(body, 'error'));
  if (error === 'invalid_grant') throw new NetworkError('renovar', error);
  throw refused(status === 401 || status < 400 ? 400 : status, error);
}

function good({ status, body }: Answer): unknown {
  const code = slug(dig(body, 'error', 'code'));
  if (status < 400 && (code === 'ok' || code === '')) return dig(body, 'data');
  if (code === 'access_token_invalid') throw new NetworkError('renovar', code);
  if (code === 'scope_not_authorized' || code === 'scope_permission_missed') {
    throw new NetworkError('permissao', code);
  }
  if (code === 'rate_limit_exceeded') throw new NetworkError('limite', code);
  throw refused(status < 400 ? 400 : status, code);
}
const bearer = (access: string) => ({ authorization: `Bearer ${access}` });

const user = z.object({
  user: z.object({
    open_id: z.string().min(1).max(128),
    username: z.string().min(1).max(60),
    follower_count: z.int().min(0).optional(),
  }),
});
async function profile(access: string) {
  const r = user.safeParse(
    good(
      await ask(API, '/v2/user/info/', {
        query: { fields: 'open_id,username,follower_count' },
        headers: bearer(access),
      }),
    ),
  );
  if (!r.success) throw new NetworkError('falha', 'profile answer');
  const { open_id, username, follower_count } = r.data.user;
  return {
    account: {
      id: open_id,
      handle: `@${username}`,
      url: `https://www.tiktok.com/@${encodeURIComponent(username)}`,
    },
    followers: follower_count ?? null,
  };
}

const count = z.int().min(0).optional();
const videos = z.object({
  videos: z
    .array(
      z.object({
        id: z.string().regex(/^\d{1,40}$/),
        title: z.string().optional(),
        video_description: z.string().optional(),
        create_time: z.int().positive(),
        view_count: count,
        like_count: count,
        comment_count: count,
        share_count: count,
      }),
    )
    .default([]),
  cursor: z.number().optional(),
  has_more: z.boolean().optional(),
});

export const tiktok: Network = {
  id: 'tiktok',
  configured: () => app() !== null,
  countsGains: true,
  login: {
    page: ({ state, redirectUri }) => {
      const url = new URL('https://www.tiktok.com/v2/auth/authorize/');
      url.search = new URLSearchParams({
        client_key: app()!.key,
        response_type: 'code',
        scope: SCOPES.join(','),
        redirect_uri: redirectUri,
        state,
      }).toString();
      return url;
    },
    exchange: async ({ code, redirectUri, now }) => {
      const r = await askToken(
        { grant_type: 'authorization_code', code, redirect_uri: redirectUri },
        now,
      );
      return SCOPES.every((s) => r.scope.includes(s)) ? r.tokens : null;
    },
    revoke: async ({ access }) => {
      const { key, secret } = app()!;
      await ask(API, '/v2/oauth/revoke/', {
        form: { client_key: key, client_secret: secret, token: access },
      });
    },
  },
  renew: async (tokens, now) => {
    if (!tokens?.refresh) throw new NetworkError('renovar', 'ended');
    if (tokens.until - now.getTime() > 10 * 60_000) return tokens;
    const form = { grant_type: 'refresh_token', refresh_token: tokens.refresh };
    return (await askToken(form, now)).tokens;
  },
  who: async (tokens) => (await profile(tokens.access)).account,
  read: async ({ tokens }) => {
    const { account, followers } = await profile(tokens.access);
    const items: Item[] = [];
    let cursor: number | undefined;
    for (let page = 0; page < PAGES; page++) {
      const r = videos.safeParse(
        good(
          await ask(API, '/v2/video/list/', {
            query: {
              fields:
                'id,title,video_description,create_time,view_count,like_count,comment_count,share_count',
            },
            json: { max_count: 20, ...(cursor === undefined ? {} : { cursor }) },
            headers: bearer(tokens.access),
          }),
        ),
      );
      if (!r.success) throw new NetworkError('falha', 'videos answer');
      for (const v of r.data.videos) {
        items.push({
          id: v.id,
          text: v.video_description || v.title || '',
          url: `${account.url}/video/${v.id}`,
          format: 'curto',
          publishedAt: new Date(v.create_time * 1000),
          views: v.view_count ?? null,
          likes: v.like_count ?? null,
          comments: v.comment_count ?? null,
          shares: v.share_count ?? null,
        });
      }
      if (!r.data.has_more || r.data.cursor === undefined) break;
      cursor = r.data.cursor;
    }
    return { account, followers, items };
  },
};
