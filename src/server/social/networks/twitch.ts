import 'server-only';
import { z } from 'zod';
import { TWITCH_CHANNEL } from '@/lib/twitch';
import { getEnv } from '../../env';
import { ask, NetworkError, refused, type Answer } from './http';
import type { Item, Network, Tokens } from './types';

/**
 * Twitch (2026-12-24): the total of followers, the recorded lives and who is watching now are
 * public, so the app's own key is enough and nobody signs in. The channel is the site's.
 */
const API = 'api.twitch.tv';

const app = () => {
  const { TWITCH_CLIENT_ID: id, TWITCH_CLIENT_SECRET: secret } = getEnv();
  return id && secret && /^[a-z0-9]{10,64}$/i.test(id) && /^[a-z0-9]{10,64}$/i.test(secret)
    ? { id, secret }
    : null;
};
function good({ status, body }: Answer): unknown {
  if (status >= 400) throw refused(status);
  return body;
}
const get = async (path: string, access: string, query: Record<string, string>) =>
  good(
    await ask(API, `/helix${path}`, {
      query,
      headers: { authorization: `Bearer ${access}`, 'client-id': app()!.id },
    }),
  );

const token = z.object({
  access_token: z.string().min(10).max(512),
  expires_in: z.number().positive(),
});
const users = z.object({
  data: z.array(
    z.object({ id: z.string().regex(/^\d{1,20}$/), login: z.string(), display_name: z.string() }),
  ),
});
async function user(access: string) {
  const r = users.safeParse(await get('/users', access, { login: TWITCH_CHANNEL }));
  if (!r.success) throw new NetworkError('falha', 'user answer');
  const u = r.data.data[0];
  if (!u) throw new NetworkError('falha', 'no such channel');
  return {
    id: u.id,
    handle: u.display_name || u.login,
    url: `https://www.twitch.tv/${encodeURIComponent(u.login)}`,
  };
}

const followers = z.object({ total: z.int().min(0) });
const videos = z.object({
  data: z.array(
    z.object({
      id: z.string().regex(/^\d{1,20}$/),
      title: z.string(),
      created_at: z.string(),
      view_count: z.int().min(0),
    }),
  ),
});
const streams = z.object({ data: z.array(z.object({ viewer_count: z.int().min(0) })) });

/** People watching right now; null when there is no live. */
export async function watching(tokens: Tokens, channelId: string): Promise<number | null> {
  const r = streams.safeParse(await get('/streams', tokens.access, { user_id: channelId }));
  if (!r.success) throw new NetworkError('falha', 'streams answer');
  return r.data.data[0]?.viewer_count ?? null;
}

export const twitch: Network = {
  id: 'twitch',
  configured: () => app() !== null,
  login: null,
  renew: async (tokens, now) => {
    if (tokens && tokens.until - now.getTime() > 60 * 60_000) return tokens;
    const a = app();
    if (!a) throw new NetworkError('falha', 'no app');
    const { status, body } = await ask('id.twitch.tv', '/oauth2/token', {
      form: { client_id: a.id, client_secret: a.secret, grant_type: 'client_credentials' },
    });
    const t = token.safeParse(body);
    if (status >= 400 || !t.success) throw new NetworkError('falha', `key refused ${status}`);
    return { access: t.data.access_token, until: now.getTime() + t.data.expires_in * 1000 };
  },
  who: (tokens) => user(tokens.access),
  read: async ({ tokens }) => {
    const account = await user(tokens.access);
    const [f, v] = [
      followers.safeParse(
        await get('/channels/followers', tokens.access, { broadcaster_id: account.id }),
      ),
      videos.safeParse(
        await get('/videos', tokens.access, { user_id: account.id, type: 'archive', first: '50' }),
      ),
    ];
    if (!f.success || !v.success) throw new NetworkError('falha', 'channel answer');
    const items: Item[] = v.data.data.map((x) => ({
      id: x.id,
      text: x.title,
      url: `https://www.twitch.tv/videos/${x.id}`,
      format: 'live',
      publishedAt: new Date(x.created_at),
      views: x.view_count,
    }));
    return { account, followers: f.data.total, items };
  },
};
