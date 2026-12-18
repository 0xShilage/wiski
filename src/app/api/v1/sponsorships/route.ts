import { movieOrderInput } from '@/server/checkout/input';
import { CheckoutProblems } from '@/server/checkout/orders';
import { route } from '@/server/http/route';
import { RL } from '@/server/ratelimit/rules';

/**
 * POST /api/v1/sponsorships — "Patrocine agora" (11 §2.1), closed on 2026-12-18: movies are
 * crowdfunded now (POST /api/v1/movies/[id]/contributions). Answers 409 MOVIE_CROWDFUNDED so an
 * old tab gets a clear message; Pix orders created before then still settle normally.
 */
export const POST = route(
  {
    methods: ['POST'],
    access: 'public',
    rateLimit: RL.orderCreate,
    body: movieOrderInput,
  },
  async () => {
    throw CheckoutProblems.movieCrowdfunded();
  },
);
