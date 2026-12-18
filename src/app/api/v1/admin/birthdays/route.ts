import { adminBirthdays, birthdayInput, putBirthday } from '@/server/community/birthdays';
import { route } from '@/server/http/route';
import { RL } from '@/server/ratelimit/rules';

/**
 * /api/v1/admin/birthdays (2026-12-18) — Admin › Aniversários. GET: every birthday set, next
 * first. PUT `{username, date: {month, day}}` sets one, `date: null` removes it. Audited.
 */
export const GET = route(
  { methods: ['GET'], access: 'moderator', rateLimit: RL.admin },
  async () => ({ birthdays: await adminBirthdays() }),
);

export const PUT = route<'moderator', typeof birthdayInput>(
  { methods: ['PUT'], access: 'moderator', rateLimit: RL.adminWrite, body: birthdayInput },
  async ({ user, requestId, body }) => putBirthday({ actor: user, requestId }, body),
);
