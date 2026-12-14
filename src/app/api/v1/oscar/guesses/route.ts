import { route } from '@/server/http/route';
import { oscarGuessInput, setOscarGuess } from '@/server/oscars/guesses';
import { RL } from '@/server/ratelimit/rules';

/**
 * PUT /api/v1/oscar/guesses — the signed-in viewer's guess for one category (2026-12-13):
 * `{category, nomineeId}`, or `nomineeId: null` to take it back. Open until the ceremony starts or
 * the category has a winner. Answers with all of the viewer's guesses.
 */
export const PUT = route<'user', typeof oscarGuessInput>(
  { methods: ['PUT'], access: 'user', rateLimit: RL.oscarGuess, body: oscarGuessInput },
  async ({ user, body }) => setOscarGuess(user, body),
);
