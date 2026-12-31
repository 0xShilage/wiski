import 'server-only';
import { randomUUID } from 'node:crypto';
import * as oidc from 'openid-client';
import { z } from 'zod';
import { addDays, diffDays, monthKeyOf } from '@/lib/panel/days';
import type { GoogleCalendarView, GoogleEventView } from '@/lib/personal/google';
import type { Repeat } from '@/lib/personal/schema';
import { db } from '../db';
import { getEnv, isGoogleLoginConfigured } from '../env';
import { HttpError } from '../http/problem';
import { logger } from '../log';
import { safeEqual, seal, unseal } from '../security/crypto';
import { decryptRecord, encryptRecord, personalKeyReady } from './crypto';

/**
 * Google Calendário in "Vida pessoal" (2026-12-24). A separate permission from the login: each
 * person gives it for their own calendars (authorization code + PKCE, offline access), and takes
 * it back here or in their Google account. The refresh token is kept like the other personal
 * records, encrypted, and never leaves the server; access tokens live a minute in this process.
 * Events are read from Google on every visit and never stored.
 *
 * Only these fixed Google hosts are called, with a timeout and no redirects.
 */
const AUTHORIZE = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN = 'https://oauth2.googleapis.com/token';
const REVOKE = 'https://oauth2.googleapis.com/revoke';
const API = 'https://www.googleapis.com/calendar/v3';
/** Their own calendars only: the list of names, and the events. */
const SCOPES = [
  'https://www.googleapis.com/auth/calendar.events.owned',
  'https://www.googleapis.com/auth/calendar.calendarlist.readonly',
];
export const CALENDAR_CALLBACK_PATH = '/api/auth/google/calendar/callback';
export const CALENDAR_COOKIE_TTL_MS = 10 * 60_000;
const PURPOSE = '__Host-wf_gcal';
const KIND = 'google';
const TIMEOUT_MS = 8_000;
const MAX_CALENDARS = 12;

export const CalendarProblems = {
  off: () =>
    new HttpError(409, 'CALENDAR_OFF', 'O Google Calendário não está ligado. Ligue de novo.'),
  unavailable: () =>
    new HttpError(502, 'CALENDAR_UNAVAILABLE', 'O Google não respondeu agora. Tente em instantes.'),
  gone: () => new HttpError(404, 'NOT_FOUND', 'Esse compromisso não está mais no Google.'),
};

export function calendarConfigured(): boolean {
  return isGoogleLoginConfigured() && personalKeyReady();
}

// ── the permission ──

const cookieSchema = z.strictObject({
  s: z.string().min(32).max(128),
  v: z.string().min(43).max(128),
  u: z.uuid(),
});
const sealKeys = () => {
  const env = getEnv();
  return { current: env.COOKIE_SEAL_KEY, previous: env.COOKIE_SEAL_KEY_PREVIOUS };
};
const redirectUri = () => new URL(CALENDAR_CALLBACK_PATH, getEnv().APP_ORIGIN).href;

/** Google's permission page, and the sealed cookie that ties the answer to this person. */
export async function beginCalendar(userId: string): Promise<{ url: URL; cookie: string }> {
  const state = oidc.randomState();
  const verifier = oidc.randomPKCECodeVerifier();
  const url = new URL(AUTHORIZE);
  url.search = new URLSearchParams({
    client_id: getEnv().GOOGLE_CLIENT_ID!,
    redirect_uri: redirectUri(),
    response_type: 'code',
    scope: SCOPES.join(' '),
    access_type: 'offline', // a refresh token…
    prompt: 'consent', // …every time it is given again
    code_challenge: await oidc.calculatePKCECodeChallenge(verifier),
    code_challenge_method: 'S256',
    state,
  }).toString();
  const cookie = seal(
    { s: state, v: verifier, u: userId },
    sealKeys(),
    PURPOSE,
    CALENDAR_COOKIE_TTL_MS,
  );
  return { url, cookie };
}

const tokenSchema = z.object({
  access_token: z.string().min(10).max(4096),
  expires_in: z.number().positive(),
  refresh_token: z.string().min(10).max(2048).optional(),
  scope: z.string().max(4000).optional(),
});

async function askToken(params: Record<string, string>) {
  const env = getEnv();
  const res = await fetch(TOKEN, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID!,
      client_secret: env.GOOGLE_CLIENT_SECRET!,
      ...params,
    }),
    redirect: 'error',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  }).catch(() => null);
  if (!res) return { ok: false as const, revoked: false };
  if (!res.ok) {
    // invalid_grant: taken back in the Google account, or expired
    const body = (await res.json().catch(() => null)) as { error?: unknown } | null;
    return { ok: false as const, revoked: body?.error === 'invalid_grant' };
  }
  const parsed = tokenSchema.safeParse(await res.json().catch(() => null));
  return parsed.success
    ? { ok: true as const, token: parsed.data }
    : { ok: false as const, revoked: false };
}

/** Finishes the permission. Returns why it failed, or null when the calendar is on. */
export async function completeCalendar(
  userId: string,
  params: URLSearchParams,
  cookieValue: string | undefined,
): Promise<'cancelado' | 'expirado' | 'incompleto' | 'falha' | null> {
  if (params.get('error')) return params.get('error') === 'access_denied' ? 'cancelado' : 'falha';
  const cookie = cookieSchema.safeParse(
    cookieValue ? unseal(cookieValue, sealKeys(), PURPOSE) : null,
  );
  const state = params.get('state');
  const code = params.get('code');
  // the same person who asked, in the same browser
  if (!cookie.success || cookie.data.u !== userId || !state || !safeEqual(state, cookie.data.s)) {
    return 'expirado';
  }
  if (!code) return 'falha';
  const r = await askToken({
    grant_type: 'authorization_code',
    code,
    code_verifier: cookie.data.v,
    redirect_uri: redirectUri(),
  });
  if (!r.ok || !r.token.refresh_token) return 'falha';
  // Google lets each permission be unticked: without both, nothing would work
  const granted = new Set((r.token.scope ?? '').split(' '));
  if (!SCOPES.every((s) => granted.has(s))) return 'incompleto';
  const id = randomUUID();
  const row = { userId, kind: KIND, id };
  await db().$transaction([
    db().personalRecord.deleteMany({ where: { userId, kind: KIND } }),
    db().personalRecord.create({
      data: { ...row, data: encryptRecord({ refresh: r.token.refresh_token }, row) },
    }),
  ]);
  access.delete(userId);
  return null;
}

async function refreshToken(userId: string): Promise<string | null> {
  if (!personalKeyReady()) return null;
  const row = await db().personalRecord.findFirst({ where: { userId, kind: KIND } });
  if (!row) return null;
  try {
    return z.object({ refresh: z.string() }).parse(decryptRecord(row.data, row)).refresh;
  } catch {
    return null;
  }
}

export async function calendarConnected(userId: string): Promise<boolean> {
  return (await db().personalRecord.count({ where: { userId, kind: KIND } })) > 0;
}

/** Turns it off here and takes the permission back at Google (best effort). */
export async function disconnectCalendar(userId: string): Promise<void> {
  const token = await refreshToken(userId);
  await db().personalRecord.deleteMany({ where: { userId, kind: KIND } });
  access.delete(userId);
  if (!token) return;
  await fetch(REVOKE, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ token }),
    redirect: 'error',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  }).catch(() => logger.warn({}, 'google calendar revoke failed'));
}

const access = new Map<string, { token: string; until: number }>();

async function accessToken(userId: string): Promise<string> {
  const have = access.get(userId);
  if (have && have.until > Date.now()) return have.token;
  const refresh = await refreshToken(userId);
  if (!refresh) throw CalendarProblems.off();
  const r = await askToken({ grant_type: 'refresh_token', refresh_token: refresh });
  if (!r.ok) {
    if (!r.revoked) throw CalendarProblems.unavailable();
    await db().personalRecord.deleteMany({ where: { userId, kind: KIND } });
    throw CalendarProblems.off();
  }
  const ttl = Math.min(r.token.expires_in - 60, 60) * 1000;
  access.set(userId, { token: r.token.access_token, until: Date.now() + Math.max(ttl, 0) });
  return r.token.access_token;
}

// ── calendars and events ──

async function api(
  userId: string,
  path: string,
  init: { method?: string; query?: Record<string, string>; body?: unknown } = {},
): Promise<unknown> {
  const url = new URL(`${API}${path}`);
  if (init.query) url.search = new URLSearchParams(init.query).toString();
  const res = await fetch(url, {
    method: init.method ?? 'GET',
    headers: {
      authorization: `Bearer ${await accessToken(userId)}`,
      ...(init.body ? { 'content-type': 'application/json' } : {}),
    },
    ...(init.body ? { body: JSON.stringify(init.body) } : {}),
    redirect: 'error',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  }).catch(() => null);
  if (!res) throw CalendarProblems.unavailable();
  if (res.status === 404 || res.status === 410) throw CalendarProblems.gone();
  if (!res.ok) {
    logger.warn({ status: res.status }, 'google calendar answered an error');
    throw CalendarProblems.unavailable();
  }
  return res.status === 204 ? null : res.json();
}

const calendarList = z.object({
  items: z
    .array(
      z.object({
        id: z.string().max(400),
        summary: z.string().default('Calendário'),
        summaryOverride: z.string().optional(),
        primary: z.boolean().optional(),
        accessRole: z.string(),
      }),
    )
    .default([]),
});

async function ownCalendars(userId: string): Promise<GoogleCalendarView[]> {
  const raw = await api(userId, '/users/me/calendarList', {
    query: { minAccessRole: 'owner', maxResults: '50' },
  });
  return calendarList
    .parse(raw)
    .items.filter((c) => c.accessRole === 'owner')
    .sort((a, b) => Number(!!b.primary) - Number(!!a.primary))
    .slice(0, MAX_CALENDARS)
    .map((c) => ({
      id: c.id,
      label: (c.summaryOverride ?? c.summary).slice(0, 60),
      primary: !!c.primary,
    }));
}

const when = z.object({ date: z.string().optional(), dateTime: z.string().optional() });
const eventList = z.object({
  items: z
    .array(
      z.object({
        id: z.string().max(1100),
        status: z.string().optional(),
        summary: z.string().optional(),
        start: when.optional(),
        end: when.optional(),
        recurringEventId: z.string().optional(),
      }),
    )
    .default([]),
});

const spParts = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'America/Sao_Paulo',
  dateStyle: 'short',
  timeStyle: 'short',
});
/** "2026-12-24 20:00" in São Paulo */
const local = (iso: string) => spParts.format(new Date(iso)).split(' ') as [string, string];

/** Google's events of one calendar as the panel shows them: one entry per day. */
export function toViews(raw: unknown, calendarId: string, from: string, to: string) {
  const out: GoogleEventView[] = [];
  for (const e of eventList.parse(raw).items) {
    if (e.status === 'cancelled' || !e.start || !e.end) continue;
    const base = {
      id: e.id,
      calendarId,
      title: (e.summary ?? '(sem título)').slice(0, 200),
      series: e.recurringEventId ?? null,
    };
    if (e.start.date && e.end.date) {
      // whole days; Google's end is the day after the last one
      const days = Math.min(Math.max(diffDays(e.start.date, e.end.date), 1), 400);
      for (let i = 0; i < days; i++) {
        out.push({ ...base, day: addDays(e.start.date, i), start: null, end: null });
      }
    } else if (e.start.dateTime && e.end.dateTime) {
      const [day, start] = local(e.start.dateTime);
      const [endDay, end] = local(e.end.dateTime);
      // past midnight: it is drawn to the end of its first day
      out.push({ ...base, day, start, end: endDay === day ? end : '23:59' });
    }
  }
  return out.filter((e) => e.day >= from && e.day <= to);
}

/** The person's calendars and their events between two days (at most ~ 2 months at a time). */
export async function readCalendar(userId: string, from: string, to: string) {
  const calendars = await ownCalendars(userId);
  const lists = await Promise.all(
    calendars.map(async (c) =>
      toViews(
        await api(userId, `/calendars/${encodeURIComponent(c.id)}/events`, {
          query: {
            timeMin: `${from}T00:00:00-03:00`,
            timeMax: `${addDays(to, 1)}T00:00:00-03:00`,
            singleEvents: 'true',
            orderBy: 'startTime',
            maxResults: '500',
          },
        }),
        c.id,
        from,
        to,
      ),
    ),
  );
  return { calendars, events: lists.flat() };
}

export type GoogleEventInput = {
  title: string;
  day: string;
  start: string | null;
  end: string | null;
  note?: string | undefined;
  repeat?: Repeat | undefined;
  /** the last day it may happen */
  until?: string | null | undefined;
};

const FREQ = { dia: 'DAILY', semana: 'WEEKLY', mes: 'MONTHLY', ano: 'YEARLY' } as const;
/** RFC 5545, with the panel's own rule for the 29th to the 31st: a short month uses its last day. */
export function rrule(e: Pick<GoogleEventInput, 'day' | 'start' | 'repeat' | 'until'>) {
  if (!e.repeat || e.repeat === 'nunca') return null;
  const parts = [`FREQ=${FREQ[e.repeat]}`];
  const [, month, date] = e.day.split('-').map(Number) as [number, number, number];
  const leap = e.repeat === 'ano' && month === 2 && date === 29;
  if (leap) parts.push('BYMONTH=2');
  if (leap || (e.repeat === 'mes' && date > 28)) {
    const days = Array.from({ length: date - 27 }, (_, i) => 28 + i);
    parts.push(`BYMONTHDAY=${days.join(',')}`, 'BYSETPOS=-1');
  }
  if (e.until) {
    // a timed event's limit is in UTC: the end of that day in São Paulo
    const last = e.start ? `${addDays(e.until, 1)}T025959Z` : e.until;
    parts.push(`UNTIL=${last.replaceAll('-', '')}`);
  }
  return `RRULE:${parts.join(';')}`;
}

function toGoogle(e: GoogleEventInput) {
  const time = (day: string, hhmm: string) => ({
    dateTime: `${day}T${hhmm}:00-03:00`,
    timeZone: 'America/Sao_Paulo',
  });
  const plusHour = () => {
    const h = Number(e.start!.slice(0, 2)) + 1;
    return h > 23 ? '23:59' : `${String(h).padStart(2, '0')}${e.start!.slice(2)}`;
  };
  const rule = rrule(e);
  return {
    summary: e.title,
    ...(e.note ? { description: e.note } : {}),
    ...(rule ? { recurrence: [rule] } : {}),
    ...(e.start
      ? { start: time(e.day, e.start), end: time(e.day, e.end ?? plusHour()) }
      : { start: { date: e.day }, end: { date: addDays(e.day, 1) } }),
  };
}

export async function createGoogleEvent(userId: string, calendarId: string, e: GoogleEventInput) {
  await api(userId, `/calendars/${encodeURIComponent(calendarId)}/events`, {
    method: 'POST',
    body: toGoogle(e),
  });
}

export async function updateGoogleEvent(
  userId: string,
  calendarId: string,
  eventId: string,
  e: GoogleEventInput,
) {
  await api(
    userId,
    `/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`,
    { method: 'PATCH', body: toGoogle(e) },
  );
}

export async function deleteGoogleEvent(userId: string, calendarId: string, eventId: string) {
  await api(
    userId,
    `/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`,
    { method: 'DELETE' },
  );
}

/** The widest window a page asks for. */
export function rangeOk(from: string, to: string): boolean {
  return to >= from && diffDays(from, to) <= 62 && monthKeyOf(from) >= '2026-01';
}
