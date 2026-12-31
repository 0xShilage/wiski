import { versionInput } from '@/server/admin/input';
import { getAdmin } from '@/server/catalog/read';
import { restoreItem } from '@/server/catalog/service';
import { route } from '@/server/http/route';
import { uuidParam } from '@/server/http/params';
import { RL } from '@/server/ratelimit/rules';

/**
 * POST /api/v1/admin/catalog/items/[id]/restore — `{expectedVersion}`: "Trazer de volta"
 * (2026-12-31); an archived title goes back to where it was.
 */
export const POST = route<'moderator', typeof versionInput, undefined, { id: string }>(
  { methods: ['POST'], access: 'moderator', rateLimit: RL.adminWrite, body: versionInput },
  async ({ body, user, requestId, params }) => {
    const id = uuidParam(params.id);
    await restoreItem({ actor: user, requestId }, id, body.expectedVersion);
    return { item: await getAdmin(id) };
  },
);
