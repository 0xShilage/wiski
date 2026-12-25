'use client';

import { Empty } from '@/components/panel/Colors';
import type { ColorId } from '@/lib/panel/colors';
import { addDays, dayMonth, diffDays } from '@/lib/panel/days';
import { seriesOf, short } from '@/lib/social/logic';
import type { SocialDayView } from '@/lib/social/numbers';
import { NETWORKS, networkLabel, type NetworkId } from '@/lib/social/options';

const W = 660;
const H = 232;
const BOX = { left: 46, right: 92, top: 14, bottom: 34 };

/** 1-2-5 steps, so the axis reads in round numbers. */
function ticksFor(max: number): number[] {
  const raw = Math.max(max, 4) / 4;
  const p = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => s >= raw)!;
  return [0, 1, 2, 3, 4].map((i) => i * step);
}

/** Followers of each network over time: one line each, named at its end. */
export function FollowersChart({
  numbers,
  now,
  days,
  colorOf,
}: {
  numbers: SocialDayView[];
  now: string;
  days: number;
  colorOf: (n: NetworkId) => ColorId;
}) {
  const from = addDays(now, -days);
  const lines = NETWORKS.map((n) => ({
    id: n.id,
    points: seriesOf(numbers, n.id).filter((m) => m.day >= from && m.day <= now),
  })).filter((l) => l.points.length);
  if (!lines.some((l) => l.points.length > 1)) {
    return <Empty>O gráfico aparece com dois dias de números, que chegam sozinhos.</Empty>;
  }
  const ticks = ticksFor(Math.max(...lines.flatMap((l) => l.points.map((p) => p.followers))));
  const max = ticks.at(-1)!;
  const x = (d: string) => BOX.left + (diffDays(from, d) / days) * (W - BOX.left - BOX.right);
  const y = (v: number) => H - BOX.bottom - (v / max) * (H - BOX.top - BOX.bottom);
  // names at the end of each line, pushed apart when two lines end together
  const names = lines
    .map((l) => ({ id: l.id, y: y(l.points.at(-1)!.followers) }))
    .sort((a, b) => a.y - b.y);
  for (let i = 1; i < names.length; i++) {
    names[i]!.y = Math.max(names[i]!.y, names[i - 1]!.y + 16);
  }
  const over = (names.at(-1)?.y ?? 0) - (H - BOX.bottom);
  if (over > 0) for (const n of names) n.y -= over;
  const marks = [0, 0.5, 1].map((f) => addDays(from, Math.round(days * f)));
  return (
    <>
      <svg
        className="wf-lchart"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={lines
          .map((l) => `${networkLabel(l.id)}: ${l.points.at(-1)!.followers} seguidores`)
          .join('; ')}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line
              x1={BOX.left}
              x2={W - BOX.right}
              y1={y(t)}
              y2={y(t)}
              className="wf-lchart__grid"
            />
            <text x={BOX.left - 8} y={y(t) + 4} textAnchor="end">
              {short(t)}
            </text>
          </g>
        ))}
        {marks.map((d, i) => (
          <text
            key={d}
            x={x(d)}
            y={H - 10}
            textAnchor={i === 0 ? 'start' : i === 2 ? 'end' : 'middle'}
          >
            {dayMonth(d)}
          </text>
        ))}
        {lines.map((l) => (
          <g key={l.id} data-cor={colorOf(l.id)}>
            <polyline
              className="wf-lchart__line"
              points={l.points.map((p) => `${x(p.day)},${y(p.followers)}`).join(' ')}
            />
            {l.points.map((p, i) => (
              <circle
                key={p.day}
                cx={x(p.day)}
                cy={y(p.followers)}
                r="4.5"
                // one number a day: past two weeks only the last one is drawn, the rest answer a hover
                className={l.points.length > 14 && i < l.points.length - 1 ? 'is-quiet' : undefined}
              >
                <title>
                  {`${networkLabel(l.id)}, ${dayMonth(p.day)}: ${p.followers.toLocaleString('pt-BR')}`}
                </title>
              </circle>
            ))}
          </g>
        ))}
        {names.map((n) => (
          <text key={n.id} x={W - BOX.right + 10} y={n.y + 4} className="wf-lchart__name">
            {networkLabel(n.id)}
          </text>
        ))}
      </svg>
      <details className="wf-asdata">
        <summary>Ver em tabela</summary>
        <div className="wf-tablebox">
          <table className="wf-table2">
            <thead>
              <tr>
                <th scope="col">Rede</th>
                <th scope="col">Dia</th>
                <th scope="col">Seguidores</th>
              </tr>
            </thead>
            <tbody>
              {lines.flatMap((l) =>
                [...l.points].reverse().map((p) => (
                  <tr key={p.day}>
                    <th scope="row">{networkLabel(l.id)}</th>
                    <td>{dayMonth(p.day)}</td>
                    <td>{p.followers.toLocaleString('pt-BR')}</td>
                  </tr>
                )),
              )}
            </tbody>
          </table>
        </div>
      </details>
    </>
  );
}
