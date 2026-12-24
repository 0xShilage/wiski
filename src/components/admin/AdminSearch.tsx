'use client';

import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { IconSearch, IconUser, IconFilm, IconChevronRight, IconPlus } from '@/components/ui/icons';
import { ADMIN_ACTIONS, adminHref, labelOf, matchActions, matchSections } from '@/lib/admin/nav';
import { adminFetch } from '@/lib/passkey-client';
import { ROLE_LABEL, type RoleName } from '@/lib/roles';
import { KIND_UI } from './types';

type Titles = {
  id: string;
  kind: 'MOVIE' | 'SERIES' | 'FRANCHISE' | 'ANIME';
  title: string;
  year: number | null;
  status: string;
}[];
type People = { username: string; role: RoleName; status: string }[];
type Row = {
  key: string;
  group: string;
  label: string;
  sub: string;
  href: string;
  icon: 'action' | 'section' | 'title' | 'person';
};

const STATUS_PT: Record<string, string> = {
  DRAFT: 'rascunho',
  ACTIVE: 'no site',
  RESERVED: 'reservado',
  SPONSORED: 'meta atingida',
  FUNDED: 'meta atingida',
  WATCHED: 'assistido',
};

/**
 * The panel's quick search (2026-12-19): Ctrl+K (⌘K on a Mac) or the search button. Things to do
 * (2026-12-24) and sections are matched here; titles and people come from GET /api/v1/admin/search. Arrows choose, Enter opens.
 */
export function AdminSearch({ open, onClose }: { open: boolean; onClose: () => void }) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState('');
  const [remote, setRemote] = useState<{ q: string; titles: Titles; people: People } | null>(null);
  const [failed, setFailed] = useState(false);
  const [cursor, setCursor] = useState(0);

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      input.current?.select();
    } else if (!open && d.open) {
      d.close();
    }
  }, [open]);

  // titles and people, a moment after the typing stops; an answer for an older text is dropped
  useEffect(() => {
    const text = q.trim();
    if (!open || text.length < 2) return;
    let stale = false;
    const run = async () => {
      const r = await adminFetch<{ titles: Titles; people: People }>(
        `/api/v1/admin/search?${new URLSearchParams({ q: text })}`,
      );
      if (stale) return;
      if (r.ok) {
        setFailed(false);
        setRemote({ q: text, ...r.data });
      } else {
        setFailed(true);
      }
    };
    const t = window.setTimeout(() => void run(), 180);
    return () => {
      stale = true;
      window.clearTimeout(t);
    };
  }, [q, open]);

  const text = q.trim();
  const live = remote && remote.q === text ? remote : null;
  // before anything is typed, the things done most often
  const actions = text ? matchActions(text).slice(0, 4) : ADMIN_ACTIONS.slice(0, 4);
  const rows: Row[] = [
    ...actions.map((a) => ({
      key: `a:${a.label}`,
      group: 'Fazer',
      label: a.label,
      sub: labelOf(a.where),
      href: adminHref(a.where, a.query),
      icon: 'action' as const,
    })),
    ...matchSections(text).map((s) => ({
      key: `s:${s.id}`,
      group: 'Abrir',
      label: s.label,
      sub: s.place || 'Seção do painel',
      href: adminHref(s.id),
      icon: 'section' as const,
    })),
    ...(live?.titles ?? []).map((t) => ({
      key: `t:${t.id}`,
      group: 'Títulos',
      label: t.title,
      sub: [KIND_UI[t.kind].one, t.year, STATUS_PT[t.status] ?? null].filter(Boolean).join(' · '),
      href: `/admin/catalogo?${new URLSearchParams({ tipo: KIND_UI[t.kind].tipo, item: t.id })}`,
      icon: 'title' as const,
    })),
    ...(live?.people ?? []).map((p) => ({
      key: `p:${p.username}`,
      group: 'Pessoas',
      label: `@${p.username}`,
      sub: [ROLE_LABEL[p.role] || 'Conta', p.status === 'SUSPENDED' ? 'suspensa' : null]
        .filter(Boolean)
        .join(' · '),
      href: `/admin/pessoas?${new URLSearchParams({ q: p.username })}`,
      icon: 'person' as const,
    })),
  ];
  const at = Math.min(cursor, Math.max(rows.length - 1, 0));

  const go = (href: string) => {
    onClose();
    window.location.assign(href);
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!rows.length) return;
      setCursor((at + (e.key === 'ArrowDown' ? 1 : rows.length - 1)) % rows.length);
    } else if (e.key === 'Enter' && rows[at]) {
      e.preventDefault();
      go(rows[at].href);
    }
  };

  return (
    <dialog
      ref={dialog}
      className="wf-asearch"
      aria-labelledby={`${id}-label`}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === dialog.current) onClose(); // the backdrop
      }}
    >
      <div className="wf-asearch__box">
        <label className="wf-asearch__field" htmlFor={`${id}-q`}>
          <IconSearch className="wf-ico" />
          <span id={`${id}-label`} className="sr-only">
            Buscar no painel
          </span>
          <input
            ref={input}
            id={`${id}-q`}
            type="search"
            className="wf-asearch__input"
            placeholder="Página, título, @pessoa ou o que fazer"
            autoComplete="off"
            spellCheck={false}
            maxLength={60}
            value={q}
            role="combobox"
            aria-expanded={rows.length > 0}
            aria-controls={`${id}-list`}
            aria-activedescendant={rows[at] ? `${id}-${at}` : undefined}
            onChange={(e) => {
              setQ(e.target.value);
              setCursor(0);
            }}
            onKeyDown={onKey}
          />
          <kbd className="wf-asearch__esc">Esc</kbd>
        </label>
        <ul id={`${id}-list`} role="listbox" aria-label="Resultados" className="wf-asearch__list">
          {rows.map((r, i) => {
            const head = i === 0 || rows[i - 1]!.group !== r.group ? r.group : null;
            return (
              <li key={r.key} role="presentation">
                {head ? (
                  <p className="wf-asearch__group" role="presentation">
                    {head}
                  </p>
                ) : null}
                <a
                  id={`${id}-${i}`}
                  role="option"
                  aria-selected={i === at}
                  href={r.href}
                  className="wf-asearch__row"
                  onMouseEnter={() => setCursor(i)}
                  onClick={(e) => {
                    e.preventDefault();
                    go(r.href);
                  }}
                >
                  <span className="wf-asearch__tile" aria-hidden="true">
                    {r.icon === 'person' ? (
                      <IconUser className="wf-ico" />
                    ) : r.icon === 'title' ? (
                      <IconFilm className="wf-ico" />
                    ) : r.icon === 'action' ? (
                      <IconPlus className="wf-ico" />
                    ) : (
                      <IconChevronRight className="wf-ico" />
                    )}
                  </span>
                  <span className="wf-asearch__text">
                    <b>{r.label}</b>
                    <span>{r.sub}</span>
                  </span>
                </a>
              </li>
            );
          })}
        </ul>
        <p className="wf-asearch__hint" role="status">
          {failed
            ? 'Não deu para buscar títulos e pessoas agora. As seções continuam aqui.'
            : text && !rows.length && (text.length < 2 || live)
              ? `Nada encontrado para “${text}”.`
              : 'Digite @nome para achar uma pessoa. Setas para escolher, Enter para abrir.'}
        </p>
      </div>
    </dialog>
  );
}
