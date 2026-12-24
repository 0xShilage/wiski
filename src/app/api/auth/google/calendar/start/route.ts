import { NextResponse } from 'next/server';
import { COOKIE, setHostCookie } from '@/server/auth/cookies';
import { getEnv } from '@/server/env';
import { route } from '@/server/http/route';
import {
  beginCalendar,
  CALENDAR_COOKIE_TTL_MS,
  calendarConfigured,
} from '@/server/personal/google-calendar';
import { RL } from '@/server/ratelimit/rules';

/** GET /api/auth/google/calendar/start → Google's permission page for the person's own calendars. */
export const GET = route<'moderator'>(
  { methods: ['GET'], access: 'moderator', rateLimit: RL.auth },
  async ({ user }) => {
    if (!calendarConfigured()) {
      return NextResponse.redirect(
        new URL('/admin/vida-agenda?google=falha', getEnv().APP_ORIGIN),
        303,
      );
    }
    const { url, cookie } = await beginCalendar(user.id);
    const res = NextResponse.redirect(url, 302);
    setHostCookie(res, COOKIE.calendar, cookie, {
      maxAgeSec: CALENDAR_COOKIE_TTL_MS / 1000,
      sameSite: 'lax',
    });
    return res;
  },
);
