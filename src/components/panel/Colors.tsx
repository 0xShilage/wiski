'use client';

import { useState, type ReactNode } from 'react';
import {
  COLORS,
  dimensionOf,
  itemColor,
  nextColor,
  ruleColor,
  type ColorDimension,
  type ColorId,
} from '@/lib/panel/colors';
import type { PagePrefs } from '@/lib/personal/schema';

type Item = { color?: ColorId | null; tags: Record<string, string | null> };

/**
 * "Cores" of a page (2026-12-24): automatic, by one of the page's dimensions, with any color
 * changed by a press on the legend; or by hand, painting one item at a time. A painted item keeps
 * its color in both.
 */
export function useColors(
  dims: ColorDimension[],
  prefs: PagePrefs,
  setPage: (patch: Partial<PagePrefs>) => void,
) {
  const [tint, setTint] = useState<ColorId>('lavanda');
  const manual = !!prefs.manual;
  return {
    dims,
    prefs,
    setPage,
    tint,
    setTint,
    manual,
    colorOf: (item: Item) => itemColor(dims, prefs, item),
  };
}
export type Colors = ReturnType<typeof useColors>;

export function ColorBar({
  colors: c,
  painted,
  onClear,
}: {
  colors: Colors;
  /** how many items were painted by hand */
  painted: number;
  onClear: () => void;
}) {
  const dim = dimensionOf(c.dims, c.prefs);
  return (
    <section className="wf-cores" aria-label="Cores">
      <h2>Cores</h2>
      <div className="wf-pick" role="group" aria-label="Como colorir">
        <button type="button" aria-pressed={!c.manual} onClick={() => c.setPage({ manual: false })}>
          Automáticas
        </button>
        <button type="button" aria-pressed={c.manual} onClick={() => c.setPage({ manual: true })}>
          À mão
        </button>
      </div>
      {c.manual ? (
        <>
          <div className="wf-cores__tints" role="group" aria-label="Cor para pintar">
            {COLORS.map((x) => (
              <button
                key={x.id}
                type="button"
                data-cor={x.id}
                aria-label={x.label}
                title={x.label}
                aria-pressed={c.tint === x.id}
                onClick={() => c.setTint(x.id)}
              />
            ))}
          </div>
          <p>Escolha uma cor e toque no quadradinho do item.</p>
          {painted ? (
            <button type="button" className="wf-linkbtn" onClick={onClear}>
              Limpar {painted === 1 ? 'o item pintado' : `os ${painted} pintados`}
            </button>
          ) : null}
        </>
      ) : (
        <>
          {c.dims.length > 1 ? (
            <div className="wf-achips" role="group" aria-label="Cor por">
              <span>Cor por</span>
              {c.dims.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  aria-pressed={d.id === dim.id}
                  onClick={() => c.setPage({ by: d.id })}
                >
                  {d.label}
                </button>
              ))}
            </div>
          ) : null}
          <ul className="wf-cores__legend">
            {dim.values.map((v) => {
              const now = ruleColor(dim, v.id, c.prefs);
              return (
                <li key={v.id}>
                  <button
                    type="button"
                    data-cor={now}
                    title="Trocar a cor"
                    onClick={() =>
                      c.setPage({
                        rules: { ...c.prefs.rules, [`${dim.id}|${v.id}`]: nextColor(now) },
                      })
                    }
                  >
                    {v.label}
                    <span className="sr-only">: trocar a cor</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}

/** An item's color square: a button that paints it while "À mão" is on. */
export function Dot({
  colors,
  item,
  name,
  onPaint,
}: {
  colors: Colors;
  item: Item;
  name: string;
  onPaint: (color: ColorId | null) => void;
}) {
  const now = colors.colorOf(item);
  if (!colors.manual) return <span className="wf-dot" data-cor={now} aria-hidden="true" />;
  return (
    <button
      type="button"
      className="wf-dot"
      data-cor={now}
      aria-label={`Pintar ${name}`}
      // a second press with the same color gives it back to the rule
      onClick={() => onPaint(item.color === colors.tint ? null : colors.tint)}
    />
  );
}

/** Up to four big numbers, as cinema tickets. */
export function Tickets({
  items,
}: {
  items: { label: string; value: string; note: string; color: ColorId }[];
}) {
  return (
    <ul className="wf-tickets">
      {items.map((t) => (
        <li key={t.label} data-cor={t.color}>
          <span>{t.label}</span>
          <b>{t.value}</b>
          <small>{t.note}</small>
        </li>
      ))}
    </ul>
  );
}

export function NoticeLine({ notice }: { notice: { ok: boolean; text: string } | null }) {
  return (
    <div role="status" className="wf-noticebox">
      {notice ? (
        <p className={notice.ok ? 'wf-toast wf-toast--ok' : 'wf-toast wf-toast--err'}>
          {notice.text}
        </p>
      ) : null}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="wf-empty">{children}</p>;
}
