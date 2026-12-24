import { route } from '@/server/http/route';
import { disconnectCalendar } from '@/server/personal/google-calendar';
import { RL } from '@/server/ratelimit/rules';

/** DELETE — turn Google Calendário off: the token is erased here and revoked at Google. */
export const DELETE = route<'moderator'>(
  { methods: ['DELETE'], access: 'moderator', rateLimit: RL.adminWrite },
  async ({ user }) => {
    await disconnectCalendar(user.id);
    return { ok: true };
  },
);
