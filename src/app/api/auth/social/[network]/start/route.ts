import { NextResponse } from 'next/server';
import { COOKIE, setHostCookie } from '@/server/auth/cookies';
import { getEnv } from '@/server/env';
import { Problems } from '@/server/http/problem';
import { route } from '@/server/http/route';
import { RL } from '@/server/ratelimit/rules';
import { beginConnect, SOCIAL_COOKIE_TTL_MS } from '@/server/social/accounts';
import { isNetwork } from '@/server/social/networks';

type P = { network: string };

/** GET /api/auth/social/[network]/start → the network's page to allow reading its numbers. */
export const GET = route<'streamer', undefined, undefined, P>(
  { methods: ['GET'], access: 'streamer', rateLimit: RL.auth },
  async ({ user, params }) => {
    if (!isNetwork(params.network)) throw Problems.notFound();
    const begun = await beginConnect(params.network, user.id);
    if (!begun) {
      return NextResponse.redirect(
        new URL(`/admin/plataformas?rede=${params.network}&conectar=falha`, getEnv().APP_ORIGIN),
        303,
      );
    }
    const res = NextResponse.redirect(begun.url, 302);
    setHostCookie(res, COOKIE.social, begun.cookie, {
      maxAgeSec: SOCIAL_COOKIE_TTL_MS / 1000,
      sameSite: 'lax',
    });
    return res;
  },
);
