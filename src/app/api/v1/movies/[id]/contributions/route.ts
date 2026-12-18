import { buyerFrom } from '@/server/checkout/http';
import { contributionInput } from '@/server/checkout/input';
import { createContribution } from '@/server/checkout/orders';
import { uuidParam } from '@/server/http/params';
import { route } from '@/server/http/route';
import { RL } from '@/server/ratelimit/rules';

/**
 * POST /api/v1/movies/[id]/contributions — "Contribuir" towards a movie (2026-12-18: movies are
 * crowdfunded). Same rules as a campaign contribution — any whole-real amount ≥ R$ 5, never more
 * than what's left, guests welcome, Turnstile, `Idempotency-Key` — and the first one opens the
 * movie's campaign (goal = its price, 30 days).
 */
export const POST = route<'public', typeof contributionInput, undefined, { id: string }>(
  {
    methods: ['POST'],
    access: 'public',
    rateLimit: RL.orderCreate,
    turnstile: 'contribute',
    body: contributionInput,
  },
  async (ctx) =>
    createContribution(buyerFrom(ctx), { movieId: uuidParam(ctx.params.id) }, ctx.body),
);
