import { siteHealth } from '@/server/admin/health';
import { route } from '@/server/http/route';
import { RL } from '@/server/ratelimit/rules';

/** GET /api/v1/admin/health — "Testar tudo" in Ajustes. */
export const GET = route<'moderator'>(
  { methods: ['GET'], access: 'moderator', rateLimit: RL.admin },
  async () => ({ health: await siteHealth() }),
);
