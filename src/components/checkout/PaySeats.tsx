import { SEAT_AISLE_AFTER, SEAT_COLS, SEAT_ROWS, type BarSeat, type SeatMap } from '@/lib/seat-map';

/** The payment card's little cinema (2026-12-22): the same 60 seats as SeatRoom, drawn flat, each
 *  row wider and taller than the one before it. */
const WIDTH = 236;
const ROWS = (() => {
  let y = 0;
  return Array.from({ length: SEAT_ROWS }, (_, r) => {
    const w = WIDTH * (0.76 + 0.048 * r);
    const h = 8 + r * 0.9;
    const gap = w * 0.014;
    const aisle = w * 0.04;
    const seat = (w - gap * (SEAT_COLS - 1) - aisle) / SEAT_COLS;
    const row = { y, h, seat, gap, aisle, left: (WIDTH - w) / 2 };
    y += h + 4;
    return row;
  });
})();
const last = ROWS[ROWS.length - 1]!;
const HEIGHT = last.y + last.h;
const r2 = (n: number) => Math.round(n * 100) / 100;

export function PayRoom({
  map,
  label,
  preview,
}: {
  map: SeatMap;
  label: string;
  /** the seats the chosen amount would light, as `row:col` */
  preview: ReadonlySet<string>;
}) {
  return (
    <svg
      className="wf-pay__room"
      viewBox={`0 0 ${WIDTH} ${r2(HEIGHT)}`}
      role="img"
      aria-label={label}
      focusable="false"
    >
      {map.seats.map((s) => {
        const row = ROWS[s.row]!;
        return (
          <rect
            key={`${s.row}:${s.col}`}
            x={r2(
              row.left + s.col * (row.seat + row.gap) + (s.col >= SEAT_AISLE_AFTER ? row.aisle : 0),
            )}
            y={r2(row.y)}
            width={r2(row.seat)}
            height={r2(row.h)}
            rx="3"
            className={
              preview.has(`${s.row}:${s.col}`)
                ? 'wf-seat wf-seat--preview'
                : `wf-seat wf-seat--${s.state}${s.mine ? ' wf-seat--mine' : ''}`
            }
          />
        );
      })}
    </svg>
  );
}

/** The room as one row of seats. Decorative: the words next to it say the amount and the seats. */
export function PayRow({ seats }: { seats: BarSeat[] }) {
  return (
    <span className="wf-pay__bar" aria-hidden="true">
      {seats.map((s, i) => (
        <span key={i} className={`is-${s}`} />
      ))}
    </span>
  );
}
