import { z } from 'zod';
import { giveBadge } from '@/server/badges/badges';
import { uuidParam } from '@/server/http/params';
import { route } from '@/server/http/route';
import { RL } from '@/server/ratelimit/rules';

const body = z.object({ username: z.string().trim().min(2).max(40) }).strict();

/** POST /api/v1/admin/badges/[id]/give — hand an open badge to an account. */
export const POST = route<'moderator', typeof body, undefined, { id: string }>(
  { methods: ['POST'], access: 'moderator', rateLimit: RL.adminWrite, body },
  async ({ user, requestId, params, body: b }) =>
    giveBadge({ actor: user, requestId }, uuidParam(params.id), b.username),
);
