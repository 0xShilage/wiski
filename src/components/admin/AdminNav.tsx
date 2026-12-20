'use client';

import Link from 'next/link';
import { useEffect, useId, useRef, useState } from 'react';
import { Logo } from '@/components/brand/Logo';
import {
  IconCalendar,
  IconChevronRight,
  IconClose,
  IconQueue,
  IconSearch,
  IconStar,
} from '@/components/ui/icons';
import {
  ADMIN_GROUPS,
  ADMIN_NAV_COOKIE,
  adminHref,
  serializeOpenGroups,
  totalPending,
  type AdminCounts,
  type AdminGroup,
  type AdminGroupId,
  type AdminSection,
} from '@/lib/admin/nav';
import { LIVE_LIMIT } from '@/lib/catalog/pricing';
import type { RoleName } from '@/lib/roles';
import { AdminSearch } from './AdminSearch';
import { RoleTag } from './RoleTag';
import { KIND_UI, type Kind } from './types';

const KINDS: Kind[] = ['MOVIE', 'SERIES', 'FRANCHISE', 'ANIME'];

export type AdminNavProps = {
  active: AdminSection;
  counts: AdminCounts;
  catalog: Record<Kind, number>;
  open: AdminGroupId[];
  hidden: AdminSection[];
  user: { username: string | null; role: RoleName };
  /** the catalogue board: which kind it shows, and switching kinds without leaving the page */
  catalogKind?: Kind;
  onCatalogKind?: (kind: Kind) => void;
};

/** Keeps which groups are open for the next page (read by the server, so nothing jumps). */
function saveOpenGroups(open: AdminGroupId[]) {
  document.cookie = `${ADMIN_NAV_COOKIE}=${serializeOpenGroups(open)}; Path=/; Max-Age=31536000; Secure; SameSite=Lax`;
}

function Count({ n, strong }: { n: number; strong?: boolean }) {
  if (!n) return null;
  return (
    <small className={strong ? 'wf-anav__count wf-anav__count--strong' : 'wf-anav__count'}>
      {n}
      <span className="sr-only"> pendente{n === 1 ? '' : 's'}</span>
    </small>
  );
}

/**
 * The panel's menu (2026-12-19, "navegação nova"): Hoje, then the sections grouped by task, each
 * group folding open and closed (kept in a cookie, so the page renders it the same way). On a
 * tablet the sidebar becomes a bar with search and "Menu"; on a phone a bar at the bottom holds
 * Hoje, Agenda, Pedidos, Moderação and "Mais". Ctrl+K opens the quick search anywhere in it.
 */
export function AdminNav({
  active,
  counts,
  catalog,
  open: initialOpen,
  hidden,
  user,
  catalogKind,
  onCatalogKind,
}: AdminNavProps) {
  const id = useId();
  const sheet = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState<AdminGroupId[]>(initialOpen);
  const [searching, setSearching] = useState(false);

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

  const toggle = (g: AdminGroupId) => {
    const next = open.includes(g) ? open.filter((x) => x !== g) : [...open, g];
    setOpen(next);
    saveOpenGroups(next);
  };

  const groups = ADMIN_GROUPS.map((g) => ({
    ...g,
    links: g.links.filter((l) => !hidden.includes(l.id)),
  })).filter((g) => g.links.length);
  const pending = totalPending(counts);

  const link = (sectionId: AdminSection, label: string, n = 0, extra?: string) => (
    <Link
      key={`${sectionId}:${label}`}
      href={adminHref(sectionId)}
      prefetch={false}
      aria-current={active === sectionId ? 'page' : undefined}
      className="wf-anav__link"
    >
      <span>{label}</span>
      {extra ? <small className="wf-anav__meta">{extra}</small> : <Count n={n} />}
    </Link>
  );

  const catalogLinks = () =>
    KINDS.map((k) => (
      <a
        key={k}
        href={`/admin/catalogo?tipo=${KIND_UI[k].tipo}`}
        aria-current={active === 'catalogo' && catalogKind === k ? 'page' : undefined}
        className="wf-anav__link"
        onClick={
          onCatalogKind
            ? (e) => {
                e.preventDefault();
                onCatalogKind(k);
              }
            : undefined
        }
      >
        <span>{KIND_UI[k].many}</span>
        <small className="wf-anav__meta">
          {catalog[k] ?? 0}/{LIVE_LIMIT[k]}
        </small>
      </a>
    ));

  const groupLinks = (g: AdminGroup) =>
    g.links.flatMap((l) =>
      l.id === 'catalogo' ? catalogLinks() : [link(l.id, l.label, l.badge ? counts[l.badge] : 0)],
    );

  const groupPending = (g: AdminGroup) =>
    g.links.reduce((s, l) => s + (l.badge ? counts[l.badge] : 0), 0) +
    (g.id === 'catalogo' ? counts.campaigns : 0);

  const hoje = (
    <Link
      href={adminHref('hoje')}
      prefetch={false}
      aria-current={active === 'hoje' ? 'page' : undefined}
      className="wf-anav__link wf-anav__link--hoje"
    >
      <span>Hoje</span>
      <Count n={pending} strong />
    </Link>
  );

  const searchButton = (compact: boolean) => (
    <button
      type="button"
      className={compact ? 'wf-anav__icon' : 'wf-anav__search'}
      aria-label={compact ? 'Buscar no painel' : undefined}
      aria-keyshortcuts="Control+K"
      onClick={() => {
        sheet.current?.close();
        setSearching(true);
      }}
    >
      <IconSearch className="wf-ico" />
      {compact ? null : (
        <>
          <span>Buscar…</span>
          <kbd>Ctrl K</kbd>
        </>
      )}
    </button>
  );

  return (
    <aside className="wf-admin__side wf-anav" aria-label="Painel">
      <div className="wf-anav__bar">
        <Link href="/" className="wf-logo" aria-label="Wiski — ver o site">
          <Logo />
        </Link>
        <span className="wf-anav__spacer" />
        {searchButton(true)}
        <button
          type="button"
          className="wf-anav__menu"
          aria-haspopup="dialog"
          onClick={() => sheet.current?.showModal()}
        >
          Menu
          <Count n={pending} strong />
        </button>
      </div>

      <div className="wf-anav__full">
        {searchButton(false)}
        <nav aria-label="Seções do painel" className="wf-anav__nav">
          {hoje}
          {groups.map((g) => {
            const isOpen = open.includes(g.id) || g.links.some((l) => l.id === active);
            const n = groupPending(g);
            return (
              <div key={g.id} className="wf-anav__group">
                <button
                  type="button"
                  className="wf-anav__head"
                  aria-expanded={isOpen}
                  aria-controls={`${id}-${g.id}`}
                  onClick={() => toggle(g.id)}
                >
                  <IconChevronRight className="wf-ico wf-anav__chev" />
                  <span className="wf-anav__name">{g.label}</span>
                  {isOpen ? null : n ? (
                    <Count n={n} strong />
                  ) : (
                    <span className="wf-anav__hint">
                      {g.id === 'catalogo'
                        ? 'Filmes, Séries, Franquias…'
                        : g.links.map((l) => l.label).join(', ')}
                    </span>
                  )}
                </button>
                <div id={`${id}-${g.id}`} className="wf-anav__links" hidden={!isOpen}>
                  {groupLinks(g)}
                </div>
              </div>
            );
          })}
        </nav>
        <div className="wf-admin__me">
          <p className="m-0 font-semibold">
            @{user.username ?? 'moderacao'} <RoleTag role={user.role} />
          </p>
          <p className="wf-admin__ok m-0 mt-1">Verificação em duas etapas ok</p>
          <Link href="/perfil" className="wf-linkbtn text-xs">
            Perfil
          </Link>
        </div>
      </div>

      <nav className="wf-anav__tabs" aria-label="Painel (celular)">
        <Link
          href={adminHref('hoje')}
          prefetch={false}
          aria-current={active === 'hoje' ? 'page' : undefined}
        >
          <svg
            className="wf-ico"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.8}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M4 11l8-7 8 7v9h-5v-6h-6v6H4z" />
          </svg>
          Hoje
          <Count n={pending} strong />
        </Link>
        <Link
          href={adminHref('agenda')}
          prefetch={false}
          aria-current={active === 'agenda' ? 'page' : undefined}
        >
          <IconCalendar className="wf-ico" />
          Agenda
        </Link>
        <Link
          href={adminHref('pedidos')}
          prefetch={false}
          aria-current={active === 'pedidos' ? 'page' : undefined}
        >
          <IconQueue className="wf-ico" />
          Pedidos
          <Count n={counts.attention} strong />
        </Link>
        <Link
          href={adminHref('moderacao')}
          prefetch={false}
          aria-current={active === 'moderacao' ? 'page' : undefined}
        >
          <IconStar className="wf-ico" />
          Moderação
          <Count n={counts.waiting} strong />
        </Link>
        <button type="button" aria-haspopup="dialog" onClick={() => sheet.current?.showModal()}>
          <svg
            className="wf-ico"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.8}
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="M4 7h16M4 12h16M4 17h16" />
          </svg>
          Mais
        </button>
      </nav>

      <dialog
        ref={sheet}
        className="wf-anav__sheet"
        aria-labelledby={`${id}-sheet`}
        onClick={(e) => {
          // the backdrop, or a section chosen (the catalogue switches kinds without a new page)
          if (e.target === sheet.current || (e.target as HTMLElement).closest('a')) {
            sheet.current?.close();
          }
        }}
      >
        <div className="wf-anav__sheet-head">
          <h2 id={`${id}-sheet`}>Todas as seções</h2>
          <button
            type="button"
            className="wf-anav__icon"
            aria-label="Fechar"
            onClick={() => sheet.current?.close()}
          >
            <IconClose className="wf-ico" />
          </button>
        </div>
        {searchButton(false)}
        <div className="wf-anav__tiles">
          <div className="wf-anav__tile-group">{hoje}</div>
          {groups.map((g) => (
            <section key={g.id} className="wf-anav__tile-group" aria-label={g.label}>
              <h3>{g.label}</h3>
              <div className="wf-anav__tile-grid">{groupLinks(g)}</div>
            </section>
          ))}
        </div>
      </dialog>

      <AdminSearch open={searching} onClose={() => setSearching(false)} />
    </aside>
  );
}
