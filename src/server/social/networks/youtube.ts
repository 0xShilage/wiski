import 'server-only';
import { z } from 'zod';
import { addDays, diffDays, today as dayOf } from '@/lib/panel/days';
import type { ItemFormat } from '@/lib/social/options';
import { getEnv, isGoogleLoginConfigured } from '../../env';
import { ask, dig, NetworkError, refused, slug, type Answer } from './http';
import type { Item, Network, Tokens } from './types';

/**
 * YouTube Data and Analytics (2026-12-24), with the site's own Google client and a permission of
 * its own, read-only. Analytics closes a day two or three days later, and tells the past at once:
 * the first reading brings three months.
 */
const DATA = 'www.googleapis.com';
const ANALYTICS = 'youtubeanalytics.googleapis.com';
const SCOPES = [
  'https://www.googleapis.com/auth/youtube.readonly',
  'https://www.googleapis.com/auth/yt-analytics.readonly',
];
const FIRST_DAYS = 90;
const LATE_DAYS = 7;
/** A vertical video of up to 3 minutes is a Short; the API has no field that says so. */
const SHORT_SECONDS = 180;

function good({ status, body }: Answer): unknown {
  if (status < 400) return body;
  const reason = slug(dig(body, 'error', 'errors', 0, 'reason') ?? dig(body, 'error', 'status'));
  if (/quota|rateLimit/i.test(reason)) throw new NetworkError('limite', reason);
  throw refused(status, reason);
}
const get = async (host: string, path: string, access: string, query: Record<string, string>) =>
  good(await ask(host, path, { query, headers: { authorization: `Bearer ${access}` } }));

const token = z.object({
  access_token: z.string().min(10).max(4096),
  expires_in: z.number().positive(),
  refresh_token: z.string().min(10).max(2048).optional(),
  scope: z.string().default(''),
});
async function askToken(form: Record<string, string>, now: Date) {
  const env = getEnv();
  const { status, body } = await ask('oauth2.googleapis.com', '/token', {
    form: { client_id: env.GOOGLE_CLIENT_ID!, client_secret: env.GOOGLE_CLIENT_SECRET!, ...form },
  });
  const t = token.safeParse(body);
  if (status < 400 && t.success) {
    const tokens: Tokens = {
      access: t.data.access_token,
      until: now.getTime() + t.data.expires_in * 1000,
      refresh: t.data.refresh_token,
    };
    return { tokens, scope: t.data.scope.split(' ') };
  }
  const error = slug(dig(body, 'error'));
  if (error === 'invalid_grant') throw new NetworkError('renovar', error);
  throw refused(status === 401 || status < 400 ? 400 : status, error);
}

const number = z
  .string()
  .regex(/^\d{1,15}$/)
  .transform(Number);
const channels = z.object({
  items: z
    .array(
      z.object({
        id: z.string().min(1).max(64),
        snippet: z.object({ title: z.string(), customUrl: z.string().optional() }),
        statistics: z.object({
          subscriberCount: number.optional(),
          hiddenSubscriberCount: z.boolean().optional(),
        }),
        contentDetails: z.object({
          relatedPlaylists: z.object({ uploads: z.string().optional() }),
        }),
      }),
    )
    .default([]),
});
async function channel(access: string) {
  const r = channels.safeParse(
    await get(DATA, '/youtube/v3/channels', access, {
      part: 'snippet,statistics,contentDetails',
      mine: 'true',
    }),
  );
  if (!r.success) throw new NetworkError('falha', 'channel answer');
  const c = r.data.items[0];
  if (!c) throw new NetworkError('permissao', 'no channel');
  const own = c.snippet.customUrl;
  return {
    account: {
      id: c.id,
      handle: (own?.startsWith('@') ? own : c.snippet.title).slice(0, 100) || 'Canal',
      url: `https://www.youtube.com/channel/${encodeURIComponent(c.id)}`,
    },
    followers: c.statistics.hiddenSubscriberCount ? null : (c.statistics.subscriberCount ?? null),
    uploads: c.contentDetails.relatedPlaylists.uploads,
  };
}

const uploads = z.object({
  items: z
    .array(z.object({ contentDetails: z.object({ videoId: z.string().regex(/^[\w-]{5,20}$/) }) }))
    .default([]),
});
const videos = z.object({
  items: z
    .array(
      z.object({
        id: z.string(),
        snippet: z.object({
          title: z.string(),
          description: z.string().default(''),
          publishedAt: z.string(),
        }),
        statistics: z
          .object({
            viewCount: number.optional(),
            likeCount: number.optional(),
            commentCount: number.optional(),
          })
          .default({}),
        contentDetails: z.object({ duration: z.string().optional() }).default({}),
        status: z.object({ privacyStatus: z.string().optional() }).default({}),
        liveStreamingDetails: z.unknown().optional(),
      }),
    )
    .default([]),
});
/** "PT1H2M3S" */
export function seconds(iso = ''): number {
  const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso);
  if (!m) return 0;
  const [d, h, min, s] = m.slice(1).map((x) => Number(x ?? 0)) as [number, number, number, number];
  return d * 86_400 + h * 3600 + min * 60 + s;
}

const report = z.object({
  rows: z
    .array(
      z.tuple([
        z.string().regex(/^\d{4}-\d\d-\d\d$/),
        z.number().min(0),
        z.number().min(0),
        z.number().min(0),
      ]),
    )
    .default([]),
});

export const youtube: Network = {
  id: 'youtube',
  configured: () => isGoogleLoginConfigured(),
  login: {
    page: ({ state, challenge, redirectUri }) => {
      const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
      url.search = new URLSearchParams({
        client_id: getEnv().GOOGLE_CLIENT_ID!,
        redirect_uri: redirectUri,
        response_type: 'code',
        scope: SCOPES.join(' '),
        access_type: 'offline',
        prompt: 'consent',
        code_challenge: challenge,
        code_challenge_method: 'S256',
        state,
      }).toString();
      return url;
    },
    exchange: async ({ code, verifier, redirectUri, now }) => {
      const r = await askToken(
        {
          grant_type: 'authorization_code',
          code,
          code_verifier: verifier,
          redirect_uri: redirectUri,
        },
        now,
      );
      if (!r.tokens.refresh) throw new NetworkError('falha', 'no refresh token');
      return SCOPES.every((s) => r.scope.includes(s)) ? r.tokens : null;
    },
    revoke: async (tokens) => {
      await ask('oauth2.googleapis.com', '/revoke', {
        form: { token: tokens.refresh ?? tokens.access },
      });
    },
  },
  renew: async (tokens, now) => {
    if (!tokens?.refresh) throw new NetworkError('renovar', 'ended');
    if (tokens.until - now.getTime() > 5 * 60_000) return tokens;
    const form = { grant_type: 'refresh_token', refresh_token: tokens.refresh };
    const r = await askToken(form, now);
    return { ...r.tokens, refresh: r.tokens.refresh ?? tokens.refresh };
  },
  who: async (tokens) => (await channel(tokens.access)).account,
  read: async ({ tokens, today, since }) => {
    const c = await channel(tokens.access);
    const items: Item[] = [];
    if (c.uploads) {
      const list = uploads.safeParse(
        await get(DATA, '/youtube/v3/playlistItems', tokens.access, {
          part: 'contentDetails',
          playlistId: c.uploads,
          maxResults: '50',
        }).catch((err: unknown) => {
          // a channel that never posted has a list that doesn't exist
          if (err instanceof NetworkError && err.detail.startsWith('404')) return { items: [] };
          throw err;
        }),
      );
      if (!list.success) throw new NetworkError('falha', 'uploads answer');
      const ids = list.data.items.map((i) => i.contentDetails.videoId);
      const found = videos.safeParse(
        ids.length
          ? await get(DATA, '/youtube/v3/videos', tokens.access, {
              part: 'snippet,statistics,contentDetails,status,liveStreamingDetails',
              id: ids.join(','),
            })
          : { items: [] },
      );
      if (!found.success) throw new NetworkError('falha', 'videos answer');
      for (const v of found.data.items) {
        const publishedAt = new Date(v.snippet.publishedAt);
        if (v.status.privacyStatus !== 'public' || Number.isNaN(publishedAt.getTime())) continue;
        const long = seconds(v.contentDetails.duration);
        const format: ItemFormat = v.liveStreamingDetails
          ? 'live'
          : long > 0 && long <= SHORT_SECONDS
            ? 'curto'
            : 'longo';
        items.push({
          id: v.id,
          text: v.snippet.title,
          url: `https://www.youtube.com/watch?v=${encodeURIComponent(v.id)}`,
          format,
          publishedAt,
          views: v.statistics.viewCount ?? null,
          likes: v.statistics.likeCount ?? null,
          comments: v.statistics.commentCount ?? null,
        });
      }
    }
    const back = since
      ? Math.min(diffDays(dayOf(since), today) + LATE_DAYS, FIRST_DAYS)
      : FIRST_DAYS;
    const r = report.safeParse(
      await get(ANALYTICS, '/v2/reports', tokens.access, {
        ids: 'channel==MINE',
        startDate: addDays(today, -back),
        endDate: today,
        metrics: 'views,subscribersGained,subscribersLost',
        dimensions: 'day',
        sort: 'day',
      }),
    );
    if (!r.success) throw new NetworkError('falha', 'report answer');
    const past: { day: string; followers: number }[] = [];
    if (!since && c.followers !== null) {
      // from today's number backwards, taking off what each day brought
      let n = c.followers;
      for (const [day, , gained, lost] of [...r.data.rows].reverse()) {
        if (day < today) past.push({ day, followers: Math.max(0, n) });
        n -= gained - lost;
      }
    }
    return {
      account: c.account,
      followers: c.followers,
      views: r.data.rows.map(([day, views]) => ({ day, views: Math.round(views) })),
      past,
      items,
    };
  },
};
