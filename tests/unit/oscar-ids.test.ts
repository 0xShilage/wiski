/**
 * 2026-12-13: nominee ids on the Oscar board, so guesses survive an edit in Admin › Oscar.
 */
import { describe, expect, it } from 'vitest';
import {
  assignNomineeIds,
  expectedNominees,
  OSCARS_DEFAULT,
  oscarWinners,
  parseNomineeLines,
  randomNomineeId,
  type OscarNominee,
} from '@/lib/oscars';

const prev: OscarNominee[] = [
  { id: 'aaa', name: 'Atriz Um', work: 'Filme A', winner: false },
  { id: 'bbb', name: 'Atriz Dois', work: 'Filme B', winner: false },
  { id: 'ccc', name: 'Atriz Três', work: 'Filme C', winner: false },
];
let n = 0;
const seq = () => `new${++n}`;

describe('assignNomineeIds', () => {
  it('keeps the id of the same name and film, even when the list is reordered', () => {
    const next = parseNomineeLines(
      'Atriz Três — Filme C\nAtriz Um — Filme A\natriz dois — filme b',
    );
    expect(assignNomineeIds(prev, next, seq).map((x) => x.id)).toEqual(['ccc', 'aaa', 'bbb']);
  });

  it('a fixed typo keeps the id of the line it replaced when the list keeps its length', () => {
    const next = parseNomineeLines(
      'Atriz Um — Filme A\nAtriz Doiss — Filme B\nAtriz Três — Filme C',
    );
    expect(assignNomineeIds(prev, next, seq).map((x) => x.id)).toEqual(['aaa', 'bbb', 'ccc']);
  });

  it('new lines get new ids; removed ones are gone', () => {
    const next = parseNomineeLines('Atriz Um — Filme A\nAtriz Nova — Filme D');
    const out = assignNomineeIds(prev, next, () => 'fresh');
    expect(out.map((x) => x.id)).toEqual(['aaa', 'fresh']);
  });

  it('one actor twice in a category (allowed from the 99th): two ids, by film', () => {
    const twice: OscarNominee[] = [
      { id: 'p1', name: 'Ator X', work: 'Filme 1', winner: false },
      { id: 'p2', name: 'Ator X', work: 'Filme 2', winner: false },
    ];
    const next = parseNomineeLines('Ator X — Filme 2\nAtor X — Filme 1\nAtor Y — Filme 3');
    expect(assignNomineeIds(twice, next, () => 'p3').map((x) => x.id)).toEqual(['p2', 'p1', 'p3']);
  });

  it('never repeats an id, even if the generator does', () => {
    const ids = ['dup', 'dup', 'ok'];
    const out = assignNomineeIds([], parseNomineeLines('A\nB'), () => ids.shift()!);
    expect(out.map((x) => x.id)).toEqual(['dup', 'ok']);
  });
});

describe('the rest', () => {
  it('random ids are 8 of a–z0–9', () => {
    for (let i = 0; i < 50; i++) expect(randomNomineeId()).toMatch(/^[a-z0-9]{8}$/);
  });
  it('five nominees per category, ten for Best Picture', () => {
    expect(expectedNominees('filme')).toBe(10);
    expect(OSCARS_DEFAULT.categories.filter((c) => expectedNominees(c.key) === 5)).toHaveLength(23);
  });
  it('oscarWinners maps each decided category to its winner', () => {
    const board = {
      ...OSCARS_DEFAULT,
      categories: [
        {
          key: 'atriz',
          name: 'Melhor atriz',
          note: null,
          nominees: [{ ...prev[1]!, winner: true }],
        },
        { key: 'ator', name: 'Melhor ator', note: null, nominees: [prev[0]!] },
      ],
    };
    expect([...oscarWinners(board)]).toEqual([['atriz', 'bbb']]);
  });
});
