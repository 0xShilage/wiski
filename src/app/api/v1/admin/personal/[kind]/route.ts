import { z } from 'zod';
import { Problems } from '@/server/http/problem';
import { route } from '@/server/http/route';
import { createPersonal, isPersonalKind, readPersonal } from '@/server/personal/store';
import { RL } from '@/server/ratelimit/rules';

type P = { kind: string };
const body = z.object({ data: z.unknown() }).strict();

/** GET /api/v1/admin/personal/[kind] — your own records of a kind; nobody else's, ever. */
export const GET = route<'moderator', undefined, undefined, P>(
  { methods: ['GET'], access: 'moderator', rateLimit: RL.admin },
  async ({ user, params }) => {
    if (!isPersonalKind(params.kind)) throw Problems.notFound();
    return { records: (await readPersonal(user.id, [params.kind]))[params.kind] };
  },
);

/** POST /api/v1/admin/personal/[kind] — keep something (validated by kind, stored encrypted). */
export const POST = route<'moderator', typeof body, undefined, P>(
  { methods: ['POST'], access: 'moderator', rateLimit: RL.adminWrite, body },
  async ({ user, params, body: b }) => {
    if (!isPersonalKind(params.kind) || params.kind === 'prefs') throw Problems.notFound();
    const record = await createPersonal(user.id, params.kind, b.data);
    return Response.json({ record }, { status: 201 });
  },
);
