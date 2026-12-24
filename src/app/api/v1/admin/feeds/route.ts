import { z } from 'zod';
import { FEED_KEYS } from '@/lib/feeds/types';
import { readFeeds, refreshNow } from '@/server/feeds/feeds';
import { route } from '@/server/http/route';
import { RL } from '@/server/ratelimit/rules';

const body = z.object({ keys: z.array(z.enum(FEED_KEYS)).min(1).max(4) }).strict();

/** POST /api/v1/admin/feeds — "Buscar agora": read these lists now, and give them back. */
export const POST = route<'moderator', typeof body>(
  { methods: ['POST'], access: 'moderator', rateLimit: RL.adminWrite, body },
  async ({ body: b }) => {
    const ok = await refreshNow(b.keys);
    return { ok, feeds: await readFeeds(b.keys) };
  },
);
