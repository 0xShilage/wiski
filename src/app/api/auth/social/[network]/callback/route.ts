import { NextResponse } from 'next/server';
import { clearHostCookie, COOKIE } from '@/server/auth/cookies';
import { getEnv } from '@/server/env';
import { Problems } from '@/server/http/problem';
import { route } from '@/server/http/route';
import { RL } from '@/server/ratelimit/rules';
import { completeConnect } from '@/server/social/accounts';
import { isNetwork } from '@/server/social/networks';

type P = { network: string };

/** GET /api/auth/social/[network]/callback — the network's answer; always back to its page. */
export const GET = route<'streamer', undefined, undefined, P>(
  { methods: ['GET'], access: 'streamer', rateLimit: RL.auth },
  async ({ req, user, requestId, params }) => {
    if (!isNetwork(params.network)) throw Problems.notFound();
    const failed = await completeConnect(
      params.network,
      { actor: user, requestId },
      req.nextUrl.searchParams,
      req.cookies.get(COOKIE.social)?.value,
    );
    const res = NextResponse.redirect(
      new URL(
        `/admin/plataformas?rede=${params.network}&conectar=${failed ?? 'ligado'}`,
        getEnv().APP_ORIGIN,
      ),
      303,
    );
    clearHostCookie(res, COOKIE.social);
    return res;
  },
);
