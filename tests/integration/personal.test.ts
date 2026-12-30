/**
 * "Vida pessoal" (2026-12-24, docs/phase-6 §90): records stored encrypted and read only by their
 * owner; Google Calendário through a permission of its own.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/server/db';
import { resetEnvCache } from '@/server/env';
import {
  beginCalendar,
  calendarConnected,
  completeCalendar,
  createGoogleEvent,
  deleteGoogleEvent,
  disconnectCalendar,
  readCalendar,
  rrule,
} from '@/server/personal/google-calendar';
import {
  createPersonal,
  deletePersonal,
  exportPersonal,
  readPersonal,
  readPrefs,
  savePrefs,
  updatePersonal,
} from '@/server/personal/store';
import { eraseMyAccount } from '@/server/users/lgpd';
import { makeUser, withAdmin } from '../support/db';

const KEY = Buffer.alloc(32, 7).toString('base64url');
const setKey = (value: string | undefined) => {
  if (value === undefined) delete process.env.PERSONAL_DATA_KEY;
  else process.env.PERSONAL_DATA_KEY = value;
  resetEnvCache();
};

beforeEach(async () => {
  setKey(KEY);
  await db().personalRecord.deleteMany({});
});
afterEach(() => {
  setKey(undefined);
  vi.unstubAllGlobals();
});

const expense = { title: 'Consulta particular', cents: 35_000, day: '2026-12-24' };

describe('personal records', () => {
  it('what is typed never reaches the database readable', async () => {
    const u = await makeUser({ role: 'STREAMER' });
    const r = await createPersonal(u.id, 'expense', expense);
    const row = await db().personalRecord.findUniqueOrThrow({ where: { id: r.id } });
    const raw = Buffer.from(row.data);
    expect(raw.includes('Consulta')).toBe(false);
    expect(raw.includes('35000')).toBe(false);
    expect((await readPersonal(u.id, ['expense'])).expense[0]!.data).toMatchObject(expense);
    // nothing about it in the log the whole team reads
    const log = await db().auditLog.findMany({ where: { actorId: u.id } });
    expect(JSON.stringify(log.map((l) => l.metadata))).not.toContain('Consulta');
  });

  it('nobody else reads, changes or deletes them, the other developer included', async () => {
    const owner = await makeUser({ role: 'SUPER_MODERATOR' });
    const other = await makeUser({ role: 'STREAMER' });
    const r = await createPersonal(owner.id, 'expense', expense);
    expect((await readPersonal(other.id, ['expense'])).expense).toEqual([]);
    await expect(updatePersonal(other.id, 'expense', r.id, 1, expense)).rejects.toMatchObject({
      status: 404,
    });
    await expect(deletePersonal(other.id, 'expense', r.id)).rejects.toMatchObject({ status: 404 });
    expect((await readPersonal(owner.id, ['expense'])).expense).toHaveLength(1);
  });

  it('a row moved to another person, or with other bytes, does not open', async () => {
    const a = await makeUser({ role: 'MODERATOR' });
    const b = await makeUser({ role: 'MODERATOR' });
    const moved = await createPersonal(a.id, 'expense', expense);
    const changed = await createPersonal(a.id, 'expense', expense);
    const fine = await createPersonal(a.id, 'expense', { ...expense, title: 'Padaria' });
    await db().personalRecord.update({ where: { id: moved.id }, data: { userId: b.id } });
    const row = await db().personalRecord.findUniqueOrThrow({ where: { id: changed.id } });
    const bytes = new Uint8Array(row.data);
    bytes[20] = bytes[20]! ^ 1;
    await db().personalRecord.update({ where: { id: changed.id }, data: { data: bytes } });
    expect((await readPersonal(b.id, ['expense'])).expense).toEqual([]);
    expect((await readPersonal(a.id, ['expense'])).expense.map((r) => r.id)).toEqual([fine.id]);
  });

  it('two tabs: the second save of the same version is refused, not lost in silence', async () => {
    const u = await makeUser({ role: 'MODERATOR' });
    const r = await createPersonal(u.id, 'expense', expense);
    const two = await updatePersonal(u.id, 'expense', r.id, 1, { ...expense, cents: 1 });
    expect(two.version).toBe(2);
    await expect(
      updatePersonal(u.id, 'expense', r.id, 1, { ...expense, cents: 2 }),
    ).rejects.toMatchObject({ status: 409, code: 'RECORD_CHANGED' });
  });

  it('refuses what is not of the kind', async () => {
    const u = await makeUser({ role: 'MODERATOR' });
    for (const bad of [
      { ...expense, cents: -1 },
      { ...expense, day: '2026-02-30' },
      { ...expense, extra: true },
      { ...expense, title: '' },
      null,
    ]) {
      await expect(createPersonal(u.id, 'expense', bad)).rejects.toMatchObject({ status: 422 });
    }
    await expect(
      createPersonal(u.id, 'link', { title: 'x', url: 'data:text/html,x', group: 'ver' }),
    ).rejects.toMatchObject({ status: 422 });
  });

  it('settings are one record, replaced whole', async () => {
    const u = await makeUser({ role: 'MODERATOR' });
    await savePrefs(u.id, { calendar: { view: 'mes' } });
    await savePrefs(u.id, { calendar: { view: 'dia' } });
    expect(await readPrefs(u.id)).toEqual({ calendar: { view: 'dia' } });
    expect(await db().personalRecord.count({ where: { userId: u.id } })).toBe(1);
  });

  it('"Baixar meus dados" has them readable; deleting the account deletes them', async () => {
    const u = await makeUser({ role: 'MODERATOR' });
    await createPersonal(u.id, 'expense', expense);
    expect((await exportPersonal(u.id)).expense).toMatchObject([expense]);
    await eraseMyAccount(u, u.username!, null);
    expect(await db().personalRecord.count({ where: { userId: u.id } })).toBe(0);
  });

  it('the database refuses a readable value or a strange kind', async () => {
    const u = await makeUser({ role: 'MODERATOR' });
    const insert = (kind: string, bytes: number) =>
      withAdmin((c) =>
        c.query(
          `INSERT INTO "PersonalRecord" (id, "userId", kind, data, "updatedAt")
           VALUES (gen_random_uuid(), $1, $2, $3, now())`,
          [u.id, kind, Buffer.alloc(bytes)],
        ),
      );
    await expect(insert('expense', 29)).rejects.toThrow(/check constraint/);
    await expect(insert('expense', 40_000)).rejects.toThrow(/check constraint/);
    await expect(insert('Não é', 64)).rejects.toThrow(/check constraint/);
    await insert('expense', 64);
  });
});

describe('Google Calendário', () => {
  const SCOPE =
    'https://www.googleapis.com/auth/calendar.events.owned https://www.googleapis.com/auth/calendar.calendarlist.readonly';
  type Call = { method: string; url: URL; body: string };
  function google(answers: Record<string, unknown>, scope = SCOPE) {
    const calls: Call[] = [];
    vi.stubGlobal('fetch', (input: string | URL, init: RequestInit = {}) => {
      const url = new URL(String(input));
      const method = init.method ?? 'GET';
      const body = init.body instanceof URLSearchParams ? init.body.toString() : init.body;
      calls.push({ method, url, body: typeof body === 'string' ? body : '' });
      if (url.hostname === 'oauth2.googleapis.com' && url.pathname === '/token') {
        return Promise.resolve(
          Response.json({
            access_token: 'access-token-1',
            expires_in: 3600,
            refresh_token: 'refresh-token-secret',
            scope,
          }),
        );
      }
      const key = Object.keys(answers).find((k) => url.pathname.endsWith(k));
      const value = key ? answers[key] : {};
      return Promise.resolve(value instanceof Response ? value : Response.json(value));
    });
    return calls;
  }
  async function connect(userId: string) {
    process.env.GOOGLE_CLIENT_ID = '123-test.apps.googleusercontent.com';
    process.env.GOOGLE_CLIENT_SECRET = 'not-a-real-secret-0000';
    resetEnvCache();
    const { url, cookie } = await beginCalendar(userId);
    const params = new URLSearchParams({ state: url.searchParams.get('state')!, code: 'abc' });
    return { url, cookie, params };
  }
  afterEach(() => {
    delete process.env.GOOGLE_CLIENT_ID;
    delete process.env.GOOGLE_CLIENT_SECRET;
    resetEnvCache();
  });

  it('asks only for the calendars, keeps the permission encrypted, and gives it back', async () => {
    const u = await makeUser({ role: 'STREAMER' });
    const calls = google({});
    const { url, cookie, params } = await connect(u.id);
    expect(url.searchParams.get('scope')).toBe(SCOPE);
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(await completeCalendar(u.id, params, cookie)).toBeNull();
    expect(await calendarConnected(u.id)).toBe(true);
    const row = await db().personalRecord.findFirstOrThrow({ where: { userId: u.id } });
    expect(Buffer.from(row.data).includes('refresh-token-secret')).toBe(false);
    // not part of the records anyone can ask for, nor of the export
    expect(JSON.stringify(await exportPersonal(u.id))).not.toContain('refresh-token');
    await disconnectCalendar(u.id);
    expect(await calendarConnected(u.id)).toBe(false);
    expect(calls.at(-1)!.url.pathname).toBe('/revoke');
    expect(calls.at(-1)!.body).toContain('refresh-token-secret');
  });

  it("another person's answer, a missing cookie or a refused permission connect nothing", async () => {
    const a = await makeUser({ role: 'MODERATOR' });
    const b = await makeUser({ role: 'MODERATOR' });
    google({});
    const { cookie, params } = await connect(a.id);
    expect(await completeCalendar(b.id, params, cookie)).toBe('expirado');
    expect(await completeCalendar(a.id, params, undefined)).toBe('expirado');
    const wrong = new URLSearchParams({ state: 'x'.repeat(43), code: 'abc' });
    expect(await completeCalendar(a.id, wrong, cookie)).toBe('expirado');
    expect(
      await completeCalendar(a.id, new URLSearchParams({ error: 'access_denied' }), cookie),
    ).toBe('cancelado');
    google({}, SCOPE.split(' ')[0]);
    expect(await completeCalendar(a.id, params, cookie)).toBe('incompleto');
    expect(await db().personalRecord.count()).toBe(0);
  });

  it('says each repeat the way the panel counts it', () => {
    const rule = (
      repeat: 'nunca' | 'dia' | 'semana' | 'mes' | 'ano',
      day: string,
      until?: string,
    ) => rrule({ day, start: null, repeat, until });
    expect(rule('nunca', '2026-12-26')).toBeNull();
    expect(rule('dia', '2026-12-26', '2026-12-31')).toBe('RRULE:FREQ=DAILY;UNTIL=20261231');
    expect(rule('semana', '2026-12-26')).toBe('RRULE:FREQ=WEEKLY');
    expect(rule('mes', '2026-12-15')).toBe('RRULE:FREQ=MONTHLY');
    // a short month uses its last day, as in the panel
    expect(rule('mes', '2026-12-31')).toBe('RRULE:FREQ=MONTHLY;BYMONTHDAY=28,29,30,31;BYSETPOS=-1');
    expect(rule('ano', '2028-02-29')).toBe(
      'RRULE:FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=28,29;BYSETPOS=-1',
    );
  });

  it('reads the events by São Paulo day, and writes back', async () => {
    const u = await makeUser({ role: 'STREAMER' });
    const calls = google({
      '/users/me/calendarList': {
        items: [
          { id: 'casa@group', summary: 'Casa', accessRole: 'owner' },
          { id: 'eu@x.com', summary: 'eu@x.com', primary: true, accessRole: 'owner' },
          { id: 'feriados', summary: 'Feriados', accessRole: 'reader' },
        ],
      },
      '/calendars/eu%40x.com/events': {
        items: [
          {
            id: 'e1',
            summary: 'Jantar',
            // 22:00 on the 24th in São Paulo
            start: { dateTime: '2026-12-25T01:00:00Z' },
            end: { dateTime: '2026-12-25T02:30:00Z' },
          },
          { id: 'e2', start: { date: '2026-12-24' }, end: { date: '2026-12-26' } },
          { id: 'e3', status: 'cancelled' },
        ],
      },
    });
    const { cookie, params } = await connect(u.id);
    await completeCalendar(u.id, params, cookie);
    const r = await readCalendar(u.id, '2026-12-21', '2026-12-27');
    expect(r.calendars.map((c) => c.label)).toEqual(['eu@x.com', 'Casa']);
    expect(r.events).toMatchObject([
      { id: 'e1', title: 'Jantar', day: '2026-12-24', start: '22:00', end: '23:30' },
      { id: 'e2', title: '(sem título)', day: '2026-12-24', start: null },
      { id: 'e2', day: '2026-12-25', start: null },
    ]);
    await createGoogleEvent(u.id, 'eu@x.com', {
      title: 'Dentista',
      day: '2026-12-26',
      start: '14:00',
      end: null,
      note: '',
    });
    expect(JSON.parse(calls.at(-1)!.body)).toMatchObject({
      summary: 'Dentista',
      start: { dateTime: '2026-12-26T14:00:00-03:00', timeZone: 'America/Sao_Paulo' },
      end: { dateTime: '2026-12-26T15:00:00-03:00' },
    });
    expect(calls.at(-1)!.body).not.toContain('recurrence');
    // every day until a day, that day included
    await createGoogleEvent(u.id, 'eu@x.com', {
      title: 'Remédio',
      day: '2026-12-26',
      start: '08:00',
      end: null,
      repeat: 'dia',
      until: '2027-01-05',
    });
    expect(JSON.parse(calls.at(-1)!.body)).toMatchObject({
      recurrence: ['RRULE:FREQ=DAILY;UNTIL=20270106T025959Z'],
    });
    await deleteGoogleEvent(u.id, 'eu@x.com', 'e1');
    expect(calls.at(-1)!.method).toBe('DELETE');
    // none of it was kept on the site
    expect(await db().personalRecord.count({ where: { userId: u.id } })).toBe(1);
  });
});
