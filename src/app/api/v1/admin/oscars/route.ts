import { route } from '@/server/http/route';
import { RL } from '@/server/ratelimit/rules';
import { getOscars, oscarsInput, setOscars } from '@/server/site/oscars';

/** GET / PUT /api/v1/admin/oscars — the Oscar page's countdown and board (2026-12-12). */
export const GET = route<'moderator'>(
  { methods: ['GET'], access: 'moderator', rateLimit: RL.admin },
  async () => getOscars(),
);

export const PUT = route<'moderator', typeof oscarsInput>(
  {
    methods: ['PUT'],
    access: 'moderator',
    rateLimit: RL.adminWrite,
    body: oscarsInput,
    // the whole board in one request: 24 categories with up to 20 contenders each
    maxBodyBytes: 96 * 1024,
  },
  async ({ body, user, requestId }) => setOscars({ actor: user, requestId }, body),
);
