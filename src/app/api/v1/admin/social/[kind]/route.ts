import { z } from 'zod';
import { Problems } from '@/server/http/problem';
import { route } from '@/server/http/route';
import { RL } from '@/server/ratelimit/rules';
import { createSocial, isSocialKind, readSocial } from '@/server/social/store';

type P = { kind: string };
const body = z.object({ data: z.unknown() }).strict();

/** GET /api/v1/admin/social/[kind] — the team's records of a kind (posts, ideas, cases…). */
export const GET = route<'moderator', undefined, undefined, P>(
  { methods: ['GET'], access: 'moderator', rateLimit: RL.admin },
  async ({ params }) => {
    if (!isSocialKind(params.kind)) throw Problems.notFound();
    return { records: (await readSocial([params.kind]))[params.kind] };
  },
);

/** POST /api/v1/admin/social/[kind] — a new one (validated by kind, audited). */
export const POST = route<'moderator', typeof body, undefined, P>(
  { methods: ['POST'], access: 'moderator', rateLimit: RL.adminWrite, body },
  async ({ user, requestId, params, body: b }) => {
    if (!isSocialKind(params.kind)) throw Problems.notFound();
    const record = await createSocial({ actor: user, requestId }, params.kind, b.data);
    return Response.json({ record }, { status: 201 });
  },
);
