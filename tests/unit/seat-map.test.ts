/** Campaign seat map (2026-11-11): how money becomes seats. */
import { describe, expect, it } from 'vitest';
import { firstAmount, quickAmounts } from '@/lib/checkout/amounts';
import {
  previewSeats,
  seatBar,
  SEAT_COLS,
  SEAT_ROWS,
  SEAT_WAVES,
  seatMap,
  seatOrder,
} from '@/lib/seat-map';

const TOTAL = SEAT_ROWS * SEAT_COLS;
const camp = (
  raised: number,
  goal = 100_000,
  remaining = goal - raised,
  state = 'OPEN' as const,
) => ({
  goalCents: goal,
  raisedCents: raised,
  remainingCents: remaining,
  state,
});
const count = (m: ReturnType<typeof seatMap>, st: string) =>
  m.seats.filter((s) => s.state === st).length;

describe('seatOrder', () => {
  it('lists every seat once, best (middle) seats first', () => {
    const order = seatOrder();
    expect(order).toHaveLength(TOTAL);
    expect(new Set(order.map((s) => `${s.row}:${s.col}`)).size).toBe(TOTAL);
    const [best] = order;
    expect([4, 5]).toContain(best!.col);
    expect([2, 3]).toContain(best!.row);
    // the corners come last
    expect(order.slice(-4).every((s) => s.col === 0 || s.col === SEAT_COLS - 1)).toBe(true);
  });
});

describe('seatMap', () => {
  it('an empty campaign is an empty room', () => {
    const m = seatMap(camp(0));
    expect([m.taken, m.held, m.percent]).toEqual([0, 0, 0]);
    expect(count(m, 'free')).toBe(TOTAL);
  });
  it('the first real centavo already takes a seat', () => {
    expect(seatMap(camp(1)).taken).toBe(1);
  });
  it('fills in proportion to the goal', () => {
    const m = seatMap(camp(50_000));
    expect(m.taken).toBe(TOTAL / 2);
    expect(m.percent).toBe(50);
    expect(count(m, 'taken')).toBe(TOTAL / 2);
  });
  it('is a full house only when the goal is met (or the campaign is funded)', () => {
    const almost = seatMap(camp(99_999));
    expect(almost.taken).toBe(TOTAL - 1);
    expect(almost.percent).toBe(99);
    expect(seatMap(camp(100_000)).taken).toBe(TOTAL);
    expect(seatMap(camp(100_000)).percent).toBe(100);
    for (const state of ['FUNDED', 'SCHEDULED', 'WATCHED'] as const)
      expect(seatMap({ ...camp(10_000), state }).taken).toBe(TOTAL);
  });
  it('pending Pix shows as reserved seats after the taken ones', () => {
    // 30% raised, 20% reserved in checkouts, 50% still open
    const m = seatMap(camp(30_000, 100_000, 50_000));
    expect(m.taken).toBe(18);
    expect(m.held).toBe(12);
    expect(count(m, 'held')).toBe(12);
    expect(seatMap(camp(30_000, 100_000, 69_999)).held).toBe(1); // a tiny hold still shows
  });
  it('"seu lugar" is one taken seat, always the same for the same viewer, never for nobody', () => {
    const a = seatMap(camp(40_000), 'viewer-a');
    const mine = a.seats.filter((s) => s.mine);
    expect(mine).toHaveLength(1);
    expect(mine[0]!.state).toBe('taken');
    const again = seatMap(camp(40_000), 'viewer-a').seats.find((s) => s.mine)!;
    expect([again.row, again.col]).toEqual([mine[0]!.row, mine[0]!.col]);
    expect(seatMap(camp(40_000)).seats.some((s) => s.mine)).toBe(false);
    expect(seatMap(camp(0), 'viewer-a').seats.some((s) => s.mine)).toBe(false);
  });
  it('lays the seats out row by row and keeps the entrance waves in range', () => {
    const m = seatMap(camp(70_000));
    expect(m.seats.map((s) => [s.row, s.col]).slice(0, 2)).toEqual([
      [0, 0],
      [0, 1],
    ]);
    expect(m.seats.every((s) => s.wave >= 0 && s.wave < SEAT_WAVES)).toBe(true);
  });
});

describe('previewSeats (2026-12-22): the seats an amount would light', () => {
  const lit = (raised: number, goal: number, amount: number) => {
    const c = camp(raised, goal);
    const m = seatMap(c);
    return { m, keys: previewSeats(m, amount, c) };
  };
  it('goes by the same proportion as the map, on free seats, best first', () => {
    const { m, keys } = lit(1_000, 3_000, 1_000);
    expect(m.taken).toBe(TOTAL / 3);
    expect(keys.size).toBe(TOTAL / 3);
    for (const s of m.seats) if (keys.has(`${s.row}:${s.col}`)) expect(s.state).toBe('free');
    const [first] = keys;
    const next = seatOrder()[m.taken]!;
    expect(first).toBe(`${next.row}:${next.col}`);
  });
  it('fills the room only with the amount that closes the goal', () => {
    expect(lit(0, 2_000, 2_000).keys.size).toBe(TOTAL);
    expect(lit(0, 2_050, 2_000).keys.size).toBeLessThan(TOTAL);
  });
  it('at least one seat for a real amount, none for nothing', () => {
    expect(lit(0, 1_000_000, 500).keys.size).toBe(1);
    expect(lit(0, 2_000, 0).keys.size).toBe(0);
    expect(lit(0, 2_000, Number.NaN).keys.size).toBe(0);
  });
});

describe('quickAmounts (2026-12-22)', () => {
  it('R$ 5, R$ 10 and the one that closes the goal, when it is within reach', () => {
    expect(quickAmounts(2_000, 500)).toEqual([500, 1000, 2000]);
    expect(quickAmounts(3_100, 500)).toEqual([500, 1000, 3100]);
    expect(quickAmounts(1_000, 500)).toEqual([500, 1000]);
    expect(quickAmounts(750, 500)).toEqual([500, 700]);
    expect(quickAmounts(500, 500)).toEqual([500]);
    expect(quickAmounts(30_000, 500)).toEqual([500, 1000, 2000]);
    expect(quickAmounts(499, 500)).toEqual([]);
  });
  it('never offers more than what is left, and opens on R$ 10 or less', () => {
    for (let left = 500; left < 12_000; left += 50) {
      const q = quickAmounts(left, 500);
      expect(Math.max(...q)).toBeLessThanOrEqual(left);
      expect(q.every((v) => v % 100 === 0)).toBe(true);
      expect(new Set(q).size).toBe(q.length);
      expect(firstAmount(q)).toBeLessThanOrEqual(1000);
    }
  });
});

describe('seatBar: the room as one row', () => {
  const c = (raisedCents: number, remainingCents: number, goalCents = 3000) => ({
    goalCents,
    raisedCents,
    remainingCents,
  });
  const count = (seats: string[]) =>
    ['taken', 'held', 'preview', 'free'].map((k) => seats.filter((s) => s === k).length);

  it('shows what is raised, what is pending and what the amount would light', () => {
    expect(count(seatBar(c(1000, 2000), 1000))).toEqual([8, 0, 8, 8]);
    expect(count(seatBar(c(1000, 1500), 500))).toEqual([8, 4, 4, 8]);
    expect(count(seatBar(c(0, 3000), 0))).toEqual([0, 0, 0, 24]);
  });

  it('is full only when the amount closes the goal; a small one still shows', () => {
    expect(count(seatBar(c(1000, 2000), 2000))).toEqual([8, 0, 16, 0]);
    expect(count(seatBar(c(99_000, 1000, 100_000), 500))[3]).toBe(1);
    expect(count(seatBar(c(100, 99_900, 100_000), 500))).toEqual([1, 0, 1, 22]);
  });
});
