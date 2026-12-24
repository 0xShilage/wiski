import { z } from 'zod';
import { uuidParam } from '@/server/http/params';
import { Problems } from '@/server/http/problem';
import { route } from '@/server/http/route';
import { deletePersonal, isPersonalKind, updatePersonal } from '@/server/personal/store';
import { RL } from '@/server/ratelimit/rules';

type P = { kind: string; id: string };
const body = z.object({ expectedVersion: z.int().min(1), data: z.unknown() }).strict();

/** PUT /api/v1/admin/personal/[kind]/[id] — replace one of your records. */
export const PUT = route<'moderator', typeof body, undefined, P>(
  { methods: ['PUT'], access: 'moderator', rateLimit: RL.adminWrite, body },
  async ({ user, params, body: b }) => {
    const id = uuidParam(params.id);
    if (!isPersonalKind(params.kind) || params.kind === 'prefs') throw Problems.notFound();
    return { record: await updatePersonal(user.id, params.kind, id, b.expectedVersion, b.data) };
  },
);

/** DELETE /api/v1/admin/personal/[kind]/[id] — gone for good (it is only yours). */
export const DELETE = route<'moderator', undefined, undefined, P>(
  { methods: ['DELETE'], access: 'moderator', rateLimit: RL.adminWrite },
  async ({ user, params }) => {
    const id = uuidParam(params.id);
    if (!isPersonalKind(params.kind) || params.kind === 'prefs') throw Problems.notFound();
    await deletePersonal(user.id, params.kind, id);
    return { ok: true };
  },
);
