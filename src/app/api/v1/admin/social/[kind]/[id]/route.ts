import { z } from 'zod';
import { uuidParam } from '@/server/http/params';
import { Problems } from '@/server/http/problem';
import { route } from '@/server/http/route';
import { RL } from '@/server/ratelimit/rules';
import { deleteSocial, isSocialKind, updateSocial } from '@/server/social/store';

type P = { kind: string; id: string };
const body = z.object({ expectedVersion: z.int().min(1), data: z.unknown() }).strict();

/** PUT /api/v1/admin/social/[kind]/[id] — replace one (refused if someone changed it meanwhile). */
export const PUT = route<'moderator', typeof body, undefined, P>(
  { methods: ['PUT'], access: 'moderator', rateLimit: RL.adminWrite, body },
  async ({ user, requestId, params, body: b }) => {
    const id = uuidParam(params.id);
    if (!isSocialKind(params.kind)) throw Problems.notFound();
    const ctx = { actor: user, requestId };
    return { record: await updateSocial(ctx, params.kind, id, b.expectedVersion, b.data) };
  },
);

/** DELETE /api/v1/admin/social/[kind]/[id] */
export const DELETE = route<'moderator', undefined, undefined, P>(
  { methods: ['DELETE'], access: 'moderator', rateLimit: RL.adminWrite },
  async ({ user, requestId, params }) => {
    const id = uuidParam(params.id);
    if (!isSocialKind(params.kind)) throw Problems.notFound();
    await deleteSocial({ actor: user, requestId }, params.kind, id);
    return { ok: true };
  },
);
