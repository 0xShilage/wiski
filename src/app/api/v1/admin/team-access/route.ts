import { z } from 'zod';
import { levelSchema, placeSchema, setAccess } from '@/server/admin/access';
import { route } from '@/server/http/route';
import { RL } from '@/server/ratelimit/rules';

const body = z.object({ userId: z.uuid(), place: placeSchema, level: levelSchema }).strict();

/** PUT /api/v1/admin/team-access — what a moderator sees and changes; Google step-up. */
export const PUT = route<'streamer', typeof body>(
  { methods: ['PUT'], access: 'streamer', stepUp: true, rateLimit: RL.adminWrite, body },
  async ({ user, requestId, body: b }) => ({
    team: await setAccess({ actor: user, requestId }, b),
  }),
);
