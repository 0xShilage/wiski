'use client';

import { useState, type FormEvent, type ReactNode } from 'react';
import { IconChevronRight, IconPlus } from '@/components/ui/icons';
import type { ColorId } from '@/lib/panel/colors';
import { Dot, type Colors } from './Colors';

/** A line of a block: an optional tick, the color square, the text and what comes after it. */
export function Row({
  colors,
  item,
  name,
  sub,
  done,
  onTick,
  onPaint,
  onOpen,
  children,
}: {
  colors: Colors;
  item: { color?: ColorId | null; key?: string; tags: Record<string, string | null> };
  name: string;
  sub?: ReactNode;
  done?: boolean;
  onTick?: (() => void) | undefined;
  onPaint?: ((color: ColorId | null) => void) | undefined;
  /** pressing the name opens it */
  onOpen?: (() => void) | undefined;
  children?: ReactNode;
}) {
  const text = (
    <>
      {name}
      {sub ? <small>{sub}</small> : null}
    </>
  );
  return (
    <li className={done ? 'is-done' : undefined}>
      {onTick ? (
        <input
          type="checkbox"
          className="wf-tick"
          aria-label={name}
          checked={!!done}
          onChange={onTick}
        />
      ) : null}
      <Dot colors={colors} item={item} name={name} {...(onPaint ? { onPaint } : {})} />
      {onOpen ? (
        <button type="button" className="wf-lines__name" onClick={onOpen}>
          {text}
        </button>
      ) : (
        <span className="wf-lines__name">{text}</span>
      )}
      {children}
    </li>
  );
}

/** One field and its button: "Leite" + adds it. Empties itself when it was kept. */
export function QuickAdd({
  label,
  placeholder,
  button,
  max = 120,
  arrow = false,
  onAdd,
}: {
  label: string;
  placeholder: string;
  /** the button's words; without them it is a "+" with the label as its name */
  button?: string;
  max?: number;
  arrow?: boolean;
  onAdd: (text: string) => Promise<boolean>;
}) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy || !text.trim()) return;
    setBusy(true);
    const ok = await onAdd(text.trim());
    setBusy(false);
    if (ok) setText('');
  }
  return (
    <form className="wf-quick" onSubmit={(e) => void submit(e)}>
      <input
        className="wf-input"
        aria-label={label}
        placeholder={placeholder}
        autoComplete="off"
        maxLength={max}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      {button ? (
        <button type="submit" className="wf-btn wf-btn--neon wf-btn--sm">
          {button}
        </button>
      ) : (
        <button type="submit" className="wf-quick__go" aria-label={`Guardar: ${label}`}>
          {arrow ? <IconChevronRight className="wf-ico" /> : <IconPlus className="wf-ico" />}
        </button>
      )}
    </form>
  );
}

/** A bar from 0 to `max`, in the item's color. */
export function Bar({
  value,
  max,
  color,
  label,
}: {
  value: number;
  max: number;
  color: ColorId;
  label: string;
}) {
  return (
    <progress
      className="wf-pbar"
      data-cor={color}
      value={Math.min(value, Math.max(max, 1))}
      max={Math.max(max, 1)}
      aria-label={label}
    />
  );
}
