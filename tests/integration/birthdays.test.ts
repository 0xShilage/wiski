/**
 * 2026-12-18: birthdays (src/server/community/birthdays.ts, /api/v1/admin/birthdays). The team
 * sets day and month by @username; the public list shows active accounts, next first.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { GET as listRoute, PUT as putRoute } from '@/app/api/v1/admin/birthdays/route';
import { db } from '@/server/db';
import { upcomingBirthdays } from '@/server/community/birthdays';
import { exportMyData } from '@/server/users/lgpd';
import { makeUser, withAdmin } from '../support/db';
import { as, hit, type Who } from '../support/live';

const put = (who: Who | null, body: unknown) =>
  hit(putRoute, 'PUT', '/api/v1/admin/birthdays', { who, body });

beforeEach(async () => {
  await db().birthday.deleteMany({});
});

describe('Admin › Aniversários', () => {
  it('a moderator sets, changes and removes a birthday; each is audited', async () => {
    const mod = await as('MODERATOR');
    const ana = await makeUser({ username: 'ana_niver' });
    const r1 = await put(mod, { username: '@Ana_Niver', date: { month: 12, day: 18 } });
    expect(r1.res.status).toBe(200);
    expect((r1.json as { birthdays: unknown[] }).birthdays).toEqual([
      expect.objectContaining({ username: 'ana_niver', month: 12, day: 18, listed: true }),
    ]);
    await put(mod, { username: 'ana_niver', date: { month: 2, day: 29 } });
    expect(await db().birthday.findUniqueOrThrow({ where: { userId: ana.id } })).toMatchObject({
      month: 2,
      day: 29,
    });
    const gone = await put(mod, { username: 'ana_niver', date: null });
    expect((gone.json as { birthdays: unknown[] }).birthdays).toEqual([]);
    const audits = await db().auditLog.findMany({
      where: { targetId: ana.id, action: { startsWith: 'birthday.' } },
      orderBy: { at: 'asc' },
    });
    expect(audits.map((a) => [a.action, a.metadata])).toEqual([
      ['birthday.set', { changed: false }],
      ['birthday.set', { changed: true }],
      ['birthday.remove', {}],
    ]);
    const list = await hit(listRoute, 'GET', '/api/v1/admin/birthdays', { who: mod });
    expect(list.res.status).toBe(200);
  });

  it('refuses a day that does not exist, an unknown person and junk', async () => {
    const mod = await as('MODERATOR');
    await makeUser({ username: 'bia_niver' });
    expect(
      (await put(mod, { username: 'bia_niver', date: { month: 2, day: 30 } })).res.status,
    ).toBe(422);
    expect(
      (await put(mod, { username: 'bia_niver', date: { month: 13, day: 1 } })).res.status,
    ).toBe(422);
    const nobody = await put(mod, { username: 'ninguem_aqui', date: { month: 1, day: 1 } });
    expect(nobody.res.status).toBe(404);
    expect((nobody.json as { code: string }).code).toBe('USER_NOT_FOUND');
    expect(
      (await put(mod, { username: 'bia_niver', date: { month: 1, day: 1, year: 1990 } })).res
        .status,
    ).toBe(422);
  });

  it('viewers cannot set or read birthdays here', async () => {
    const viewer = await as('USER');
    expect(
      (await put(viewer, { username: viewer.user.username, date: { month: 1, day: 1 } })).res
        .status,
    ).toBe(404);
    expect(
      (await hit(listRoute, 'GET', '/api/v1/admin/birthdays', { who: viewer })).res.status,
    ).toBe(404);
    expect(await db().birthday.count()).toBe(0);
  });
});

describe('the public list', () => {
  it('next first from today in São Paulo, active accounts only', async () => {
    const [a, b, c, suspended] = await Promise.all([
      makeUser({ username: 'hoje_niver' }),
      makeUser({ username: 'jan_niver' }),
      makeUser({ username: 'dez_niver' }),
      makeUser({ username: 'susp_niver', status: 'SUSPENDED' }),
    ]);
    await db().birthday.createMany({
      data: [
        { userId: a.id, month: 12, day: 18 },
        { userId: b.id, month: 1, day: 2 },
        { userId: c.id, month: 12, day: 31 },
        { userId: suspended.id, month: 12, day: 20 },
      ],
    });
    const now = new Date('2026-12-18T23:30:00Z'); // 20:30 in São Paulo
    const list = await upcomingBirthdays(now);
    expect(list.map((x) => [x.username, x.inDays])).toEqual([
      ['hoje_niver', 0],
      ['dez_niver', 13],
      ['jan_niver', 15],
    ]);
  });
});

describe('data', () => {
  it('the database refuses dates that do not exist', async () => {
    const u = await makeUser();
    for (const [month, day] of [
      [2, 30],
      [4, 31],
      [0, 10],
      [13, 1],
      [6, 0],
    ]) {
      await expect(
        withAdmin((c) =>
          c.query(
            `INSERT INTO "Birthday" ("userId", month, day, "updatedAt") VALUES ($1, $2, $3, now())`,
            [u.id, month, day],
          ),
        ),
      ).rejects.toThrow(/violates check constraint/);
    }
  });

  it('is in the data export and goes with the account', async () => {
    const u = await makeUser({ username: 'lgpd_niver' });
    await db().birthday.create({ data: { userId: u.id, month: 7, day: 4 } });
    const data = (await exportMyData(u, null)) as { birthday: unknown };
    expect(data.birthday).toEqual(expect.objectContaining({ month: 7, day: 4 }));
    await db().user.delete({ where: { id: u.id } });
    expect(await db().birthday.count({ where: { userId: u.id } })).toBe(0);
  });
});
