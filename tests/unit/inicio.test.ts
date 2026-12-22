import { describe, expect, it } from 'vitest';
import { almostThere, litSeats, missing } from '@/lib/catalog/almost';
import type { PublicItem } from '@/lib/catalog/types';
import { hourLabel, liveHeading, startsIn } from '@/lib/live/next-live';

const item = (
  title: string,
  kind: PublicItem['kind'],
  raisedCents: number,
  goalCents: number,
  over: { state?: string; campaign?: string } = {},
) =>
  ({
    id: title,
    title,
    kind,
    slug: title.toLowerCase(),
    state: over.state ?? 'ACTIVE',
    campaign: { goalCents, raisedCents, state: over.campaign ?? 'OPEN' },
  }) as unknown as PublicItem;

describe('"Falta pouco"', () => {
  it('mixes every kind, the ones missing the least first', () => {
    const list = almostThere([
      item('Filme', 'MOVIE', 1000, 3000),
      item('Série', 'SERIES', 9000, 10_000),
      item('Anime', 'ANIME', 500, 4000),
      item('Franquia', 'FRANCHISE', 6000, 8000),
    ]);
    expect(list.map((i) => i.title)).toEqual(['Série', 'Franquia', 'Filme', 'Anime']);
    expect(list.map(missing)).toEqual([1000, 2000, 2000, 3500]);
  });

  it('is empty while no open vaquinha has money', () => {
    expect(
      almostThere([
        item('Sem dinheiro', 'MOVIE', 0, 2000),
        item('Pausada', 'SERIES', 1000, 2000, { campaign: 'PAUSED' }),
        item('Cheia', 'ANIME', 2000, 2000),
        item('Vista', 'MOVIE', 1000, 2000, { state: 'WATCHED' }),
        { ...item('Sem vaquinha', 'MOVIE', 0, 1), campaign: null } as PublicItem,
      ]),
    ).toEqual([]);
  });

  it('shows five at most; the seats are never all off nor all lit', () => {
    const many = Array.from({ length: 9 }, (_, i) => item(`T${i}`, 'MOVIE', 500, 2000 + i * 100));
    expect(almostThere(many)).toHaveLength(5);
    expect(litSeats({ raisedCents: 1, goalCents: 100_000 }, 24)).toBe(1);
    expect(litSeats({ raisedCents: 1000, goalCents: 2000 }, 24)).toBe(12);
    expect(litSeats({ raisedCents: 99_999, goalCents: 100_000 }, 24)).toBe(23);
  });
});

describe('the next live', () => {
  const now = new Date('2026-12-22T15:00:00-03:00');
  it('says the day the São Paulo way', () => {
    expect(liveHeading(new Date('2026-12-22T20:00:00-03:00'), now)).toBe('Hoje, 20h');
    expect(liveHeading(new Date('2026-12-23T00:30:00-03:00'), now)).toBe('Amanhã, 0h30');
    expect(liveHeading(new Date('2026-12-25T18:30:00-03:00'), now)).toBe('Sexta, 25/12, 18h30');
    expect(liveHeading(new Date('2026-12-26T09:00:00-03:00'), now)).toBe('Sábado, 26/12, 9h');
    expect(hourLabel(new Date('2026-12-22T09:05:00-03:00'))).toBe('9h05');
  });
  it('says how long is left', () => {
    const at = (min: number) => new Date(now.getTime() + min * 60_000);
    expect(startsIn(at(192), now)).toBe('A live começa em 3 h 12 min.');
    expect(startsIn(at(120), now)).toBe('A live começa em 2 h.');
    expect(startsIn(at(12), now)).toBe('A live começa em 12 min.');
    expect(startsIn(at(24 * 60), now)).toBe('A live começa em 1 dia.');
    expect(startsIn(at(3 * 24 * 60 + 5), now)).toBe('A live começa em 3 dias.');
    expect(startsIn(at(-20), now)).toBe('A live começa a qualquer momento.');
  });
});
