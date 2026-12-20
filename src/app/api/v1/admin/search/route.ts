import { adminSearchQuery } from '@/server/admin/input';
import { adminSearch } from '@/server/admin/search';
import { route } from '@/server/http/route';
import { RL } from '@/server/ratelimit/rules';

/** GET /api/v1/admin/search?q= — the panel's quick search: titles and people (2026-12-19). */
export const GET = route<'moderator', undefined, typeof adminSearchQuery>(
  { methods: ['GET'], access: 'moderator', rateLimit: RL.admin, query: adminSearchQuery },
  async ({ query }) => adminSearch(query.q),
);
