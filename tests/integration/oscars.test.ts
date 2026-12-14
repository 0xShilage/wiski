/**
 * 2026-12-12: the Oscar page's board (Admin › Oscar): defaults, a save that sanitises and audits,
 * one winner per category, and the compare-and-set that stops two editors overwriting each other.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { PUT as oscarsRoute } from '@/app/api/v1/admin/oscars/route';
import { OSCAR_CATEGORIES, OSCARS_DEFAULT, nomineeLines, parseNomineeLines } from '@/lib/oscars';
import { db } from '@/server/db';
import { getOscars } from '@/server/site/oscars';
import { as, hit, type Who } from '../support/live';

beforeEach(async () => {
  await db().appSetting.deleteMany({ where: { key: 'oscars' } });
});

const put = (who: Who, body: unknown) =>
  hit(oscarsRoute, 'PUT', '/api/v1/admin/oscars', { who, body });

const boardWith = (nominees: { name: string; work: string | null; winner: boolean }[]) => ({
  ...OSCARS_DEFAULT,
  categories: OSCARS_DEFAULT.categories.map((c) =>
    c.key === 'atriz' ? { ...c, note: 'Indicadas', nominees } : c,
  ),
});

describe('Oscar board', () => {
  it('shows the 99th ceremony and its 24 categories, empty, until someone saves', async () => {
    const v = await getOscars();
    expect(v.version).toBeNull();
    expect(v.board.edition).toBe(99);
    expect(v.board.ceremonyAt).toBe('2027-03-14T23:00:00.000Z');
    expect(v.board.nominationsOn).toBe('2027-01-21');
    expect(v.board.categories.map((c) => c.key)).toEqual(OSCAR_CATEGORIES.map((c) => c.key));
    expect(v.board.categories).toHaveLength(24);
    expect(v.board.categories.every((c) => c.nominees.length === 0)).toBe(true);
  });

  it('saves the whole board, sanitised and audited; the next save needs the new version', async () => {
    const mod = await as('MODERATOR');
    const r = await put(mod, {
      version: null,
      board: boardWith([
        { name: '  Fernanda​ Torres ', work: 'Ainda Estou Aqui', winner: true },
        { name: 'Outra Atriz', work: '', winner: false },
      ]),
    });
    expect(r.res.status).toBe(200);
    const saved = r.json as { board: { categories: { key: string }[] }; version: string };
    const atriz = saved.board.categories.find((c) => c.key === 'atriz');
    expect(atriz && 'nominees' in atriz ? atriz.nominees : null).toEqual([
      {
        id: expect.stringMatching(/^[a-z0-9]{8}$/),
        name: 'Fernanda Torres',
        work: 'Ainda Estou Aqui',
        winner: true,
      },
      {
        id: expect.stringMatching(/^[a-z0-9]{8}$/),
        name: 'Outra Atriz',
        work: null,
        winner: false,
      },
    ]);
    expect(atriz && 'note' in atriz ? atriz.note : null).toBe('Indicadas');
    expect(saved.version).toEqual(expect.any(String));
    const log = await db().auditLog.findFirst({
      where: { action: 'oscars.update' },
      orderBy: { id: 'desc' },
    });
    expect(log?.metadata).toEqual({ categories: 24, nominees: 2, winners: 1 });

    // a stale editor (still holding version null) is refused, nothing overwritten
    const stale = await put(mod, { version: null, board: OSCARS_DEFAULT });
    expect(stale.res.status).toBe(409);
    expect(stale.json.code).toBe('OSCARS_CHANGED');
    expect(
      (await getOscars()).board.categories.find((c) => c.key === 'atriz')!.nominees,
    ).toHaveLength(2);

    const again = await put(mod, { version: saved.version, board: OSCARS_DEFAULT });
    expect(again.res.status).toBe(200);
  });

  it('one winner per category, no repeated keys', async () => {
    const mod = await as('MODERATOR');
    const two = await put(mod, {
      version: null,
      board: boardWith([
        { name: 'A', work: null, winner: true },
        { name: 'B', work: null, winner: true },
      ]),
    });
    expect(two.res.status).toBe(422);
    const dup = await put(mod, {
      version: null,
      board: {
        ...OSCARS_DEFAULT,
        categories: [OSCARS_DEFAULT.categories[0], OSCARS_DEFAULT.categories[0]],
      },
    });
    expect(dup.res.status).toBe(422);
    expect((await getOscars()).version).toBeNull();
  });

  it('viewers cannot change it (admin routes answer 404 to them)', async () => {
    const user = await as('USER');
    const r = await put(user, { version: null, board: OSCARS_DEFAULT });
    expect(r.res.status).toBe(404);
    expect((await getOscars()).version).toBeNull();
  });
});

describe('contender lines', () => {
  it('"Nome — Filme" with a leading * for the winner, and back', () => {
    const list = parseNomineeLines(
      '* Fernanda Torres — Ainda Estou Aqui\nAnora\n\n  Song Title - Some Film  \nJean-Luc – Film',
    );
    expect(list).toEqual([
      { name: 'Fernanda Torres', work: 'Ainda Estou Aqui', winner: true },
      { name: 'Anora', work: null, winner: false },
      { name: 'Song Title', work: 'Some Film', winner: false },
      { name: 'Jean-Luc', work: 'Film', winner: false },
    ]);
    expect(parseNomineeLines(nomineeLines(list))).toEqual(list);
  });
});
