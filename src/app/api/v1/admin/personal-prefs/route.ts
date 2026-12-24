import { z } from 'zod';
import { route } from '@/server/http/route';
import { savePrefs } from '@/server/personal/store';
import { RL } from '@/server/ratelimit/rules';

const body = z.object({ prefs: z.unknown() }).strict();

/** PUT /api/v1/admin/personal-prefs — how your panel looks: colors, blocks, the calendar. */
export const PUT = route<'moderator', typeof body>(
  { methods: ['PUT'], access: 'moderator', rateLimit: RL.adminWrite, body },
  async ({ user, body: b }) => ({ prefs: await savePrefs(user.id, b.prefs) }),
);
