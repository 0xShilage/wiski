'use client';

import Link from 'next/link';
import { useEffect, useRef, type ReactNode } from 'react';
import {
  adminHref,
  placeOf,
  tabOf,
  tabPending,
  visibleTabs,
  type AdminCounts,
  type AdminSection,
} from '@/lib/admin/nav';

/** How many things wait, as a small number (nothing when it is zero). */
export function PendingCount({ n }: { n: number }) {
  if (!n) return null;
  return (
    <small className="wf-anav__count">
      {n}
      <span className="sr-only"> {n === 1 ? 'pendente' : 'pendentes'}</span>
    </small>
  );
}

/**
 * The head of every panel page (2026-12-24): the place's name, its tabs, and — for a tab that
 * holds several pages — those pages as chips. The open page's name completes the heading for a
 * screen reader ("Financeiro: Pedidos").
 */
export function AdminHead({
  active,
  title,
  counts,
  hidden,
  headingId,
  actions,
}: {
  active: AdminSection;
  /** the page's own name in the heading, when it isn't its menu label (Títulos: Filmes, Séries…) */
  title?: string;
  counts: AdminCounts;
  hidden: AdminSection[];
  headingId: string;
  /** the page's main buttons, beside the heading */
  actions?: ReactNode;
}) {
  const place = placeOf(active);
  const current = tabOf(active);
  const tabs = visibleTabs(place, hidden);
  const page = title ?? current.links.find((l) => l.id === active)!.label;
  const chips = current.links.filter((l) => l.id === active || !hidden.includes(l.id));
  // on a phone the tabs scroll sideways: the open one starts in sight
  const row = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = row.current;
    const on = el?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!el || !on) return;
    const [a, b] = [el.getBoundingClientRect(), on.getBoundingClientRect()];
    el.scrollLeft += b.left - a.left - (a.width - b.width) / 2;
  }, [active]);
  return (
    <header className="wf-ahead">
      <div className="wf-ahead__top">
        <h1 className="wf-h1" id={headingId}>
          {place.label}
          {page === place.label ? null : <span className="sr-only">: {page}</span>}
        </h1>
        {actions}
      </div>
      {tabs.length > 1 ? (
        <nav ref={row} aria-label={`Abas de ${place.label}`} className="wf-atabs">
          {tabs.map((t) => (
            <Link
              key={t.label}
              href={adminHref(t.links[0]!.id)}
              prefetch={false}
              aria-current={t.label === current.label ? 'page' : undefined}
            >
              {t.label}
              <PendingCount n={tabPending(t, counts)} />
            </Link>
          ))}
        </nav>
      ) : null}
      {chips.length > 1 ? (
        <nav aria-label={current.label} className="wf-achips">
          {chips.map((l) => (
            <Link
              key={l.id}
              href={adminHref(l.id)}
              prefetch={false}
              aria-current={l.id === active ? 'page' : undefined}
            >
              {l.label}
              <PendingCount n={l.badge ? counts[l.badge] : 0} />
            </Link>
          ))}
        </nav>
      ) : null}
    </header>
  );
}
