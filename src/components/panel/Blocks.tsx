'use client';

import { useState, type ReactNode } from 'react';
import { IconChevronLeft, IconChevronRight, IconClose } from '@/components/ui/icons';
import type { PagePrefs } from '@/lib/personal/schema';

export type Block = {
  id: string;
  title: string;
  /** takes two thirds of the row unless the person says otherwise */
  wide?: boolean;
  /** beside the title */
  extra?: ReactNode;
  body: ReactNode;
};

/**
 * The movable blocks of a page (2026-12-24): "Personalizar" lets each one go earlier or later,
 * get wider or narrower, or be hidden; it is kept per person. The order on the screen is the
 * order in the page, so the keyboard and a screen reader follow it too.
 */
export function Blocks({
  blocks,
  prefs,
  setPage,
  editing,
}: {
  blocks: Block[];
  prefs: PagePrefs;
  setPage: (patch: Partial<PagePrefs>) => void;
  editing: boolean;
}) {
  const ids = blocks.map((b) => b.id);
  // new blocks come after the ones already ordered
  const known = (prefs.order ?? []).filter((id) => ids.includes(id));
  const order = [...known, ...ids.filter((id) => !known.includes(id))];
  const hidden = new Set(prefs.hidden ?? []);
  const shown = order.filter((id) => !hidden.has(id));
  const isWide = (b: Block) => prefs.wide?.[b.id] ?? !!b.wide;
  const swap = (id: string, by: number) => {
    const other = shown[shown.indexOf(id) + by];
    if (!other) return;
    setPage({ order: order.map((x) => (x === id ? other : x === other ? id : x)) });
  };
  return (
    <>
      {editing ? (
        <p className="wf-blocks__hint">
          Mude a ordem e a largura dos blocos, ou esconda o que não usa.
          {hidden.size ? ' Escondidos: ' : ''}
          {blocks
            .filter((b) => hidden.has(b.id))
            .map((b) => (
              <button
                key={b.id}
                type="button"
                className="wf-btn wf-btn--ghost wf-btn--sm"
                onClick={() => setPage({ hidden: [...hidden].filter((x) => x !== b.id) })}
              >
                Mostrar {b.title}
              </button>
            ))}
        </p>
      ) : null}
      <div className="wf-blocks">
        {shown.map((id, i) => {
          const b = blocks.find((x) => x.id === id)!;
          return (
            <section
              key={id}
              className={isWide(b) ? 'wf-block is-wide' : 'wf-block'}
              aria-labelledby={`bl-${id}`}
            >
              <div className="wf-block__head">
                <h2 id={`bl-${id}`}>{b.title}</h2>
                {b.extra}
              </div>
              {editing ? (
                <div className="wf-block__edit" role="group" aria-label={`Bloco ${b.title}`}>
                  <button
                    type="button"
                    aria-label={`${b.title}: antes`}
                    disabled={i === 0}
                    onClick={() => swap(id, -1)}
                  >
                    <IconChevronLeft className="wf-ico" />
                  </button>
                  <button
                    type="button"
                    aria-label={`${b.title}: depois`}
                    disabled={i === shown.length - 1}
                    onClick={() => swap(id, 1)}
                  >
                    <IconChevronRight className="wf-ico" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setPage({ wide: { ...prefs.wide, [id]: !isWide(b) } })}
                  >
                    {isWide(b) ? 'Estreitar' : 'Alargar'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPage({ hidden: [...hidden, id] })}
                    aria-label={`Esconder ${b.title}`}
                  >
                    <IconClose className="wf-ico" />
                    Esconder
                  </button>
                </div>
              ) : null}
              {b.body}
            </section>
          );
        })}
      </div>
    </>
  );
}

export function useEditing() {
  const [editing, setEditing] = useState(false);
  const button = (
    <button
      type="button"
      className="wf-btn wf-btn--ghost wf-btn--sm"
      aria-pressed={editing}
      onClick={() => setEditing(!editing)}
    >
      {editing ? 'Pronto' : 'Personalizar'}
    </button>
  );
  return { editing, button };
}
