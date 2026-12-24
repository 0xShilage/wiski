import { NextResponse } from 'next/server';
import { clearHostCookie, COOKIE } from '@/server/auth/cookies';
import { getEnv } from '@/server/env';
import { route } from '@/server/http/route';
import { completeCalendar } from '@/server/personal/google-calendar';
import { RL } from '@/server/ratelimit/rules';

/** GET /api/auth/google/calendar/callback — Google's answer; always back to the agenda. */
export const GET = route<'moderator'>(
  { methods: ['GET'], access: 'moderator', rateLimit: RL.auth },
  async ({ req, user }) => {
    const failed = await completeCalendar(
      user.id,
      req.nextUrl.searchParams,
      req.cookies.get(COOKIE.calendar)?.value,
    );
    const res = NextResponse.redirect(
      new URL(`/admin/vida-agenda?google=${failed ?? 'ligado'}`, getEnv().APP_ORIGIN),
      303,
    );
    clearHostCookie(res, COOKIE.calendar);
    return res;
  },
);
