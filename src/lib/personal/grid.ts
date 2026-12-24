/** Placing appointments on the day's grid, in quarters of an hour (2026-12-24). Pure. */
import { minutesOf } from '@/lib/panel/days';

export type Timed = { start: string; end: string | null };
export type Placed<T> = { item: T; row: number; span: number; lane: number; lanes: number };

const QUARTER = 15;
const DAY_END = 24 * 60;

/** Rows count from 1 at `startHour`; what ends before it is left out. At most 3 side by side. */
export function placeDay<T extends Timed>(items: T[], startHour: number): Placed<T>[] {
  const from = startHour * 60;
  const all = items
    .map((item) => {
      const a = minutesOf(item.start);
      const b = item.end ? minutesOf(item.end) : a + 60;
      const start = Math.max(Math.floor(a / QUARTER), from / QUARTER);
      const end = Math.min(Math.max(Math.ceil(b / QUARTER), start + 2), DAY_END / QUARTER);
      return { item, b, start: Math.min(start, end - 2), end };
    })
    .filter((x) => x.b > from)
    .sort((x, y) => x.start - y.start || y.end - x.end);

  const out: Placed<T>[] = [];
  let group: { at: number; lane: number; end: number }[] = [];
  let groupEnd = -1;
  const close = () => {
    const lanes = Math.min(Math.max(1, ...group.map((g) => g.lane)), 3);
    for (const g of group) {
      out[g.at]!.lanes = lanes;
      out[g.at]!.lane = Math.min(g.lane, lanes);
    }
    group = [];
  };
  for (const x of all) {
    if (x.start >= groupEnd) close();
    const taken = new Set(group.filter((g) => g.end > x.start).map((g) => g.lane));
    let lane = 1;
    while (taken.has(lane)) lane++;
    group.push({ at: out.length, lane, end: x.end });
    groupEnd = Math.max(group.length === 1 ? -1 : groupEnd, x.end);
    out.push({
      item: x.item,
      row: x.start - from / QUARTER + 1,
      span: x.end - x.start,
      lane,
      lanes: 1,
    });
  }
  close();
  return out;
}

/** The row of a time (the "now" line); null when it is above the grid. */
export function rowOf(hhmm: string, startHour: number): number | null {
  const q = Math.floor((minutesOf(hhmm) - startHour * 60) / QUARTER);
  return q < 0 ? null : q + 1;
}

/** The time a press on the grid means, rounded down to half an hour. */
export function timeAt(fraction: number, startHour: number): string {
  const minutes = startHour * 60 + Math.max(0, Math.min(fraction, 0.999)) * (24 - startHour) * 60;
  const half = Math.floor(minutes / 30) * 30;
  return `${String(Math.floor(half / 60)).padStart(2, '0')}:${half % 60 ? '30' : '00'}`;
}
