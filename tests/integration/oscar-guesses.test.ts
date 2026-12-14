/**
 * 2026-12-13: Oscar guesses (src/server/oscars/guesses.ts, prisma/migrations/*_oscar_guesses_*).
 * A viewer with a username picks one nominee per category; it can change or be taken back until
 * the ceremony starts or the category has a winner. Right guesses make the ranking on /oscar.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { PUT as guessRoute } from '@/app/api/v1/oscar/guesses/route';
import { OSCARS_DEFAULT, type OscarsBoard } from '@/lib/oscars';
import { db } from '@/server/db';
import { exportMyData } from '@/server/users/lgpd';
import { oscarRanking, setOscarGuess } from '@/server/oscars/guesses';
import { getOscars } from '@/server/site/oscars';
import { makeUser, withAdmin } from '../support/db';
import { signedIn } from '../support/http';
import { as, hit, type Who } from '../support/live';

const N = (id: string, name: string, winner = false) => ({ id, name, work: 'Filme', winner });

async function saveBoard(over: (b: OscarsBoard) => OscarsBoard = (b) => b) {
  const base: OscarsBoard = {
    ...OSCARS_DEFAULT,
    categories: OSCARS_DEFAULT.categories.map((c) =>
      c.key === 'atriz'
        ? { ...c, nominees: [N('a1', 'Atriz Um'), N('a2', 'Atriz Dois'), N('a3', 'Atriz Três')] }
        : c.key === 'ator'
          ? { ...c, nominees: [N('b1', 'Ator Um'), N('b2', 'Ator Dois')] }
          : c,
    ),
  };
  await db().appSetting.upsert({
    where: { key: 'oscars' },
    create: { key: 'oscars', value: over(base) },
    update: { value: over(base) },
  });
}
const markWinner = (key: string, id: string) => (b: OscarsBoard) => ({
  ...b,
  categories: b.categories.map((c) =>
    c.key === key ? { ...c, nominees: c.nominees.map((n) => ({ ...n, winner: n.id === id })) } : c,
  ),
});

const put = (who: Who | null, body: unknown) =>
  hit(guessRoute, 'PUT', '/api/v1/oscar/guesses', { who, body });

const before = new Date('2027-01-30T12:00:00Z');

beforeEach(async () => {
  await db().oscarGuess.deleteMany({});
  await db().appSetting.deleteMany({ where: { key: 'oscars' } });
});

describe('Oscar guesses', () => {
  it('a viewer picks, changes and takes back a guess; a guest is turned away', async () => {
    await saveBoard();
    const viewer = await as('USER');
    expect((await put(null, { category: 'atriz', nomineeId: 'a1' })).res.status).toBe(401);

    const r1 = await put(viewer, { category: 'atriz', nomineeId: 'a1' });
    expect(r1.res.status).toBe(200);
    expect(r1.json).toEqual({ guesses: { atriz: 'a1' } });
    const r2 = await put(viewer, { category: 'atriz', nomineeId: 'a2' });
    expect(r2.json).toEqual({ guesses: { atriz: 'a2' } });
    await put(viewer, { category: 'ator', nomineeId: 'b1' });
    const r3 = await put(viewer, { category: 'atriz', nomineeId: null });
    expect(r3.json).toEqual({ guesses: { ator: 'b1' } });
    expect(await db().oscarGuess.count({ where: { userId: viewer.user.id } })).toBe(1);
  });

  it('refuses a nominee from another category, a category without nominees and junk', async () => {
    await saveBoard();
    const viewer = await as('USER');
    expect((await put(viewer, { category: 'atriz', nomineeId: 'b1' })).res.status).toBe(422);
    const empty = await put(viewer, { category: 'filme', nomineeId: 'x1' });
    expect(empty.res.status).toBe(409);
    expect((empty.json as { code: string }).code).toBe('OSCAR_NO_NOMINEES');
    expect((await put(viewer, { category: 'nada', nomineeId: 'a1' })).res.status).toBe(404);
    expect((await put(viewer, { category: 'atriz', nomineeId: 'A1!' })).res.status).toBe(422);
    expect(
      (await put(viewer, { category: 'atriz', nomineeId: 'a1', extra: true })).res.status,
    ).toBe(422);
  });

  it('closes a category once it has a winner, and everything once the ceremony starts', async () => {
    await saveBoard(markWinner('ator', 'b2'));
    const viewer = await as('USER');
    const decided = await put(viewer, { category: 'ator', nomineeId: 'b1' });
    expect(decided.res.status).toBe(409);
    expect((decided.json as { code: string }).code).toBe('OSCAR_CATEGORY_DECIDED');

    const at = new Date(OSCARS_DEFAULT.ceremonyAt);
    await expect(
      setOscarGuess(viewer.user, { category: 'atriz', nomineeId: 'a1' }, at),
    ).rejects.toMatchObject({ code: 'OSCAR_GUESSES_CLOSED', status: 409 });
    await expect(
      setOscarGuess(viewer.user, { category: 'atriz', nomineeId: 'a1' }, before),
    ).resolves.toEqual({ guesses: { atriz: 'a1' } });
  });

  it('asks for a username first, and a suspended account cannot guess', async () => {
    await saveBoard();
    const noName = await makeUser({ username: null });
    await expect(
      setOscarGuess(noName, { category: 'atriz', nomineeId: 'a1' }, before),
    ).rejects.toMatchObject({ code: 'ONBOARDING_REQUIRED' });
    const banned = await makeUser({ status: 'SUSPENDED' });
    await expect(
      setOscarGuess(banned, { category: 'atriz', nomineeId: 'a1' }, before),
    ).rejects.toMatchObject({ code: 'ACCOUNT_SUSPENDED' });
    // and the route says so to a signed-in viewer without a username
    const who: Who = { user: noName, auth: await signedIn(noName, new Date()) };
    expect((await put(who, { category: 'atriz', nomineeId: 'a1' })).res.status).toBe(409);
  });

  it('ranks right guesses: equal scores share a place, opted-out people and the streamer are left out', async () => {
    await saveBoard();
    const [ana, bia, caio, quiet, streamer] = await Promise.all([
      makeUser({ username: 'ana_oscar' }),
      makeUser({ username: 'bia_oscar' }),
      makeUser({ username: 'caio_oscar' }),
      makeUser({ username: 'quiet_oscar' }),
      makeUser({ username: 'iara_oscar', role: 'STREAMER' }),
    ]);
    await db().user.update({ where: { id: quiet.id }, data: { showAchievements: false } });
    const g = (u: { id: string }, category: string, nomineeId: string) =>
      db().oscarGuess.create({ data: { edition: 99, userId: u.id, category, nomineeId } });
    await Promise.all([
      g(ana, 'atriz', 'a1'),
      g(ana, 'ator', 'b2'),
      g(bia, 'atriz', 'a1'),
      g(bia, 'ator', 'b2'),
      g(caio, 'atriz', 'a1'),
      g(caio, 'ator', 'b1'),
      g(quiet, 'atriz', 'a1'),
      g(quiet, 'ator', 'b2'),
      g(streamer, 'atriz', 'a1'),
      g(streamer, 'ator', 'b2'),
    ]);

    const none = await oscarRanking((await getOscars()).board, ana.id);
    expect(none).toEqual({
      decided: 0,
      participants: 5,
      rows: [],
      me: { correct: 0, position: null },
    });

    await saveBoard((b) => markWinner('ator', 'b2')(markWinner('atriz', 'a1')(b)));
    const board = (await getOscars()).board;
    const r = await oscarRanking(board, caio.id);
    expect(r.decided).toBe(2);
    expect(r.participants).toBe(5);
    expect(r.rows.map((x) => [x.position, x.username, x.value])).toEqual([
      [1, 'ana_oscar', 2],
      [1, 'bia_oscar', 2],
      [3, 'caio_oscar', 1],
    ]);
    expect(r.me).toEqual({ correct: 1, position: 3 });
    // someone out of the ranking still sees their own score
    expect((await oscarRanking(board, quiet.id)).me).toEqual({ correct: 2, position: null });
    expect((await oscarRanking(board, null)).me).toBeNull();
  });

  it('boards saved before nominee ids get n1, n2… on read; a save keeps the ids it is given', async () => {
    await db().appSetting.create({
      data: {
        key: 'oscars',
        value: {
          ...OSCARS_DEFAULT,
          categories: OSCARS_DEFAULT.categories.map((c) =>
            c.key === 'atriz'
              ? { ...c, nominees: [{ name: 'Sem Id', work: null, winner: false }] }
              : c,
          ),
        },
      },
    });
    const atriz = (await getOscars()).board.categories.find((c) => c.key === 'atriz')!;
    expect(atriz.nominees[0]!.id).toBe('n1');
  });

  it('the database refuses a category or nominee id the board could never have', async () => {
    const u = await makeUser();
    for (const [category, nomineeId] of [
      ['Atriz', 'a1'],
      ['x', 'a1'],
      ['atriz', 'A1'],
      ['atriz', 'a-1'],
    ]) {
      await expect(
        withAdmin((c) =>
          c.query(
            `INSERT INTO "OscarGuess" (edition, "userId", category, "nomineeId", "updatedAt") VALUES (99, $1, $2, $3, now())`,
            [u.id, category, nomineeId],
          ),
        ),
      ).rejects.toThrow(/violates check constraint/);
    }
  });

  it('the data export lists the guesses', async () => {
    await saveBoard();
    const viewer = await as('USER');
    await put(viewer, { category: 'atriz', nomineeId: 'a3' });
    const data = (await exportMyData(viewer.user, null)) as { oscarGuesses: unknown[] };
    expect(data.oscarGuesses).toEqual([
      expect.objectContaining({ edition: 99, category: 'atriz', nomineeId: 'a3' }),
    ]);
  });
});
