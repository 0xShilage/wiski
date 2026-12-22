'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { CATALOG_TABS } from './nav-items';

/**
 * Filmes · Séries · Franquias · Animes (2026-12-22): the pages inside the "Catálogo" tab. It sits in
 * the header, in the room the four old tabs left next to the logo (phones: a row of its own under
 * the logo), so the pages below keep their design and their place. Only on those four pages: a
 * title's page has its own way back.
 */
export function CatalogTabs() {
  const path = usePathname() ?? '/';
  if (!CATALOG_TABS.some((t) => t.href === path)) return null;
  return (
    <nav aria-label="Catálogo" className="wf-cattabs">
      {CATALOG_TABS.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          prefetch={false}
          aria-current={t.href === path ? 'page' : undefined}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
