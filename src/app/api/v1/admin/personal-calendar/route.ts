import { z } from 'zod';
import { clock, day, line, prose } from '@/lib/panel/fields';
import type { CalendarAnswer } from '@/lib/personal/google';
import { REPEATS } from '@/lib/personal/schema';
import { Problems } from '@/server/http/problem';
import { route } from '@/server/http/route';
import {
  calendarConnected,
  createGoogleEvent,
  deleteGoogleEvent,
  rangeOk,
  readCalendar,
  updateGoogleEvent,
} from '@/server/personal/google-calendar';
import { RL } from '@/server/ratelimit/rules';

const calendarId = z.string().min(1).max(400);
const eventId = z.string().min(1).max(1100);
const fields = {
  title: line(120),
  day,
  start: clock.nullable(),
  end: clock.nullable(),
  note: prose(600).optional(),
};
const ordered = (e: { start: string | null; end: string | null }) =>
  !e.end || (!!e.start && e.end > e.start);
const late = { path: ['end'], error: 'O fim precisa ser depois do começo.' };
const createBody = z
  .strictObject({
    calendarId,
    ...fields,
    repeat: z.enum(REPEATS).default('nunca'),
    until: day.nullable().default(null),
  })
  .refine(ordered, late)
  .refine((e) => !e.until || e.until >= e.day, {
    path: ['until'],
    error: 'O último dia precisa ser depois do primeiro.',
  });
const updateBody = z.strictObject({ calendarId, eventId, ...fields }).refine(ordered, late);
const deleteBody = z.strictObject({ calendarId, eventId });
const query = z.strictObject({ from: day, to: day });

/** GET ?from&to — your own Google events, read from Google now (nothing is stored). */
export const GET = route<'moderator', undefined, typeof query>(
  { methods: ['GET'], access: 'moderator', rateLimit: RL.admin, query },
  async ({ user, query: q }) => {
    if (!rangeOk(q.from, q.to)) {
      throw Problems.validation([{ path: 'to', message: 'Período grande demais.' }]);
    }
    if (!(await calendarConnected(user.id))) {
      return { connected: false, calendars: [], events: [] } satisfies CalendarAnswer;
    }
    return { connected: true, ...(await readCalendar(user.id, q.from, q.to)) };
  },
);

/** POST — a new event in one of your calendars. */
export const POST = route<'moderator', typeof createBody>(
  { methods: ['POST'], access: 'moderator', rateLimit: RL.adminWrite, body: createBody },
  async ({ user, body: { calendarId: id, ...e } }) => {
    await createGoogleEvent(user.id, id, e);
    return Response.json({ ok: true }, { status: 201 });
  },
);

/** PATCH — change an event (one occurrence, when it repeats). */
export const PATCH = route<'moderator', typeof updateBody>(
  { methods: ['PATCH'], access: 'moderator', rateLimit: RL.adminWrite, body: updateBody },
  async ({ user, body: { calendarId: c, eventId: id, ...e } }) => {
    await updateGoogleEvent(user.id, c, id, e);
    return { ok: true };
  },
);

/** DELETE — remove an event (one occurrence when it repeats; all of them with the series' id). */
export const DELETE = route<'moderator', typeof deleteBody>(
  { methods: ['DELETE'], access: 'moderator', rateLimit: RL.adminWrite, body: deleteBody },
  async ({ user, body }) => {
    await deleteGoogleEvent(user.id, body.calendarId, body.eventId);
    return { ok: true };
  },
);
