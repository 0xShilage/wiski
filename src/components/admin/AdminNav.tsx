'use client';

import Link from 'next/link';
import { useEffect, useId, useRef, useState } from 'react';
import { Logo } from '@/components/brand/Logo';
import {
  IconBroadcast,
  IconCalendar,
  IconCard,
  IconClose,
  IconFilm,
  IconHome,
  IconMenu,
  IconPeople,
  IconPlus,
  IconSearch,
  IconWindow,
} from '@/components/ui/icons';
import {
  ADMIN_ACTIONS,
  ADMIN_PHONE_PLACES,
  ADMIN_PLACES,
  adminHref,
  placeOf,
  placePending,
  visibleTabs,
  type AdminCounts,
  type AdminPlace,
  type AdminPlaceId,
  type AdminSection,
} from '@/lib/admin/nav';
import type { RoleName } from '@/lib/roles';
import { AdminSearch } from './AdminSearch';
import { PendingCount } from './AdminTabs';
import { RoleTag } from './RoleTag';

const ICON: Record<AdminPlaceId, typeof IconHome> = {
  hoje: IconHome,
  agenda: IconCalendar,
  live: IconBroadcast,
  catalogo: IconFilm,
  financeiro: IconCard,
  comunidade: IconPeople,
  site: IconWindow,
};

export type AdminNavProps = {
  active: AdminSection;
  counts: AdminCounts;
  hidden: AdminSection[];
  user: { username: string | null; role: RoleName };
};

/**
 * The panel's frame (2026-12-24, "painel novo"): a bar on top (logo, search, "Criar", the
 * profile), the eight places at the side, and on a phone a bar at the bottom with Hoje, Live,
 * Catálogo, Financeiro and "Mais". Each place's tabs are in AdminHead. Ctrl+K searches anywhere.
 */
export function AdminNav({ active, counts, hidden, user }: AdminNavProps) {
  const id = useId();
  const sheet = useRef<HTMLDialogElement>(null);
  const [searching, setSearching] = useState(false);
  const here = placeOf(active).id;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        sheet.current?.close();
        setSearching(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const placeLink = (p: AdminPlace) => {
    const Icon = ICON[p.id];
    return (
      <Link
        key={p.id}
        href={adminHref(p.tabs[0]!.links[0]!.id)}
        prefetch={false}
        aria-current={p.id === here ? 'page' : undefined}
      >
        <Icon className="wf-ico" />
        <span>{p.label}</span>
        <PendingCount n={placePending(p, counts)} />
      </Link>
    );
  };

  const me = (className: string) => (
    <Link href="/perfil" className={className}>
      <span className="sr-only">Seu perfil: </span>
      <span>@{user.username ?? 'moderacao'}</span> <RoleTag role={user.role} />
    </Link>
  );

  return (
    <>
      <header className="wf-atop">
        <Link href="/" className="wf-logo" aria-label="Wiski — ver o site">
          <Logo />
        </Link>
        <span className="wf-atop__spacer" />
        <button
          type="button"
          className="wf-atop__search"
          aria-keyshortcuts="Control+K"
          onClick={() => setSearching(true)}
        >
          <IconSearch className="wf-ico" />
          <span>Buscar ou fazer</span>
          <kbd>Ctrl K</kbd>
        </button>
        <button type="button" className="wf-atop__create" popoverTarget={`${id}-create`}>
          <IconPlus className="wf-ico" />
          <span>Criar</span>
        </button>
        {me('wf-admin__me')}
      </header>

      <div
        id={`${id}-create`}
        popover="auto"
        className="wf-acreate"
        role="group"
        aria-label="Criar"
      >
        {ADMIN_ACTIONS.map((a) =>
          a.create ? (
            // a full page load: the form it opens may be on the page already open
            <a key={a.label} href={adminHref(a.where, a.query)}>
              <b>{a.create.label}</b>
              <span>{a.create.hint}</span>
            </a>
          ) : null,
        )}
      </div>

      <nav className="wf-anav" aria-label="Seções do painel">
        {ADMIN_PLACES.map(placeLink)}
      </nav>

      <nav className="wf-abar" aria-label="Painel (celular)">
        {ADMIN_PLACES.filter((p) => ADMIN_PHONE_PLACES.includes(p.id)).map(placeLink)}
        <button type="button" aria-haspopup="dialog" onClick={() => sheet.current?.showModal()}>
          <IconMenu className="wf-ico" />
          <span>Mais</span>
          <PendingCount
            n={ADMIN_PLACES.filter((p) => !ADMIN_PHONE_PLACES.includes(p.id)).reduce(
              (s, p) => s + placePending(p, counts),
              0,
            )}
          />
        </button>
      </nav>

      <dialog
        ref={sheet}
        className="wf-asheet"
        aria-labelledby={`${id}-sheet`}
        onClick={(e) => {
          // the backdrop, or a section chosen
          if (e.target === sheet.current || (e.target as HTMLElement).closest('a')) {
            sheet.current?.close();
          }
        }}
      >
        <div className="wf-asheet__head">
          <h2 id={`${id}-sheet`}>Todas as seções</h2>
          <button
            type="button"
            className="wf-asheet__close"
            aria-label="Fechar"
            onClick={() => sheet.current?.close()}
          >
            <IconClose className="wf-ico" />
          </button>
        </div>
        {me('wf-asheet__me')}
        {ADMIN_PLACES.map((p) => (
          <section key={p.id} aria-label={p.label}>
            <h3>{p.label}</h3>
            <div className="wf-asheet__grid">
              {visibleTabs(p, hidden).flatMap((t) =>
                t.links.map((l) => (
                  <Link
                    key={l.id}
                    href={adminHref(l.id)}
                    prefetch={false}
                    aria-current={l.id === active ? 'page' : undefined}
                  >
                    <span>{l.label}</span>
                    <PendingCount n={l.badge ? counts[l.badge] : 0} />
                  </Link>
                )),
              )}
            </div>
          </section>
        ))}
      </dialog>

      <AdminSearch open={searching} onClose={() => setSearching(false)} />
    </>
  );
}
