import { route } from '@/server/http/route';
import { RL } from '@/server/ratelimit/rules';
import { auditQuery } from '@/server/admin/input';
import { auditPage } from '@/server/audit/viewer';

/** GET /api/v1/admin/audit?action=&area=&actor=&before= — the audit log (read-only). */
export const GET = route<'moderator', undefined, typeof auditQuery>(
  { methods: ['GET'], access: 'moderator', rateLimit: RL.admin, query: auditQuery },
  async ({ query }) =>
    auditPage({
      ...(query.action ? { action: query.action } : {}),
      ...(query.area ? { area: query.area } : {}),
      ...(query.actor ? { actor: query.actor } : {}),
      ...(query.before ? { before: query.before } : {}),
    }),
);
