'use client';

import { useState } from 'react';
import { Empty, NoticeLine } from '@/components/panel/Colors';
import { actionPt, areaOf, HISTORY_AREAS, historyDay } from '@/lib/admin/history';
import { addDays, timeNow, today } from '@/lib/panel/days';
import type { ColorId } from '@/lib/panel/colors';
import { adminFetch } from '@/lib/passkey-client';

type Entry = {
  id: string;
  at: string;
  actor: string;
  action: string;
  targetType: string;
  targetId: string | null;
  about: string | null;
  metadata: unknown;
};
type Page = { entries: Entry[]; next: string | null };

const COLOR: Record<string, ColorId> = {
  agenda: 'lavanda',
  live: 'rosa',
  catalogo: 'agua',
  financeiro: 'verde',
  comunidade: 'ambar',
  site: 'azul',
  redes: 'coral',
  entrada: 'claro',
};

/**
 * Site › Histórico (2026-12-24): the audit log in words, one block per day. Read-only. The exact
 * record (the action's own name and its details) is one press away on each line.
 */
export function HistoryPanel({
  initial,
  people,
}: {
  initial: Page;
  people: { id: string; username: string }[];
}) {
  const [page, setPage] = useState(initial);
  const [who, setWho] = useState('');
  const [area, setArea] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const query = (actor: string, place: string, before?: string) => {
    const q = new URLSearchParams();
    if (actor) q.set('actor', actor);
    if (place) q.set('area', place);
    if (before) q.set('before', before);
    return q.size ? `?${q}` : '';
  };

  async function load(actor: string, place: string, before?: string) {
    setBusy(true);
    const r = await adminFetch<Page>(`/api/v1/admin/audit${query(actor, place, before)}`);
    setBusy(false);
    setProblem(r.ok ? null : r.problem.detail);
    if (r.ok) {
      setPage(before ? { ...r.data, entries: [...page.entries, ...r.data.entries] } : r.data);
    }
  }

  const now = today();
  const days = new Map<string, Entry[]>();
  for (const e of page.entries) {
    const d = today(new Date(e.at));
    days.set(d, [...(days.get(d) ?? []), e]);
  }

  return (
    <div className="wf-stack">
      <div className="wf-bar">
        <label className="wf-inline">
          Pessoa
          <select
            className="wf-input"
            value={who}
            onChange={(e) => {
              setWho(e.target.value);
              void load(e.target.value, area);
            }}
          >
            <option value="">Todas</option>
            {people.map((p) => (
              <option key={p.id} value={p.id}>
                @{p.username}
              </option>
            ))}
          </select>
        </label>
        <label className="wf-inline">
          Área
          <select
            className="wf-input"
            value={area}
            onChange={(e) => {
              setArea(e.target.value);
              void load(who, e.target.value);
            }}
          >
            <option value="">Todas</option>
            {HISTORY_AREAS.map((a) => (
              <option key={a.id} value={a.id}>
                {a.label}
              </option>
            ))}
          </select>
        </label>
        <div className="wf-bar__end">
          <a
            className="wf-btn wf-btn--sm wf-btn--ghost"
            href={`/api/v1/admin/audit/export${query(who, area)}`}
            download
          >
            Baixar planilha
          </a>
        </div>
      </div>
      <NoticeLine notice={problem ? { ok: false, text: problem } : null} />
      {[...days].map(([day, entries]) => (
        <section key={day} className="wf-block wf-hist">
          <h2>{historyDay(day, now, addDays(now, -1))}</h2>
          <ul className="wf-lines">
            {entries.map((e) => {
              const place = areaOf(e.action);
              return (
                <li key={e.id}>
                  <time dateTime={e.at}>{timeNow(new Date(e.at))}</time>
                  <span className="wf-dot" data-cor={COLOR[place?.id ?? 'entrada']} aria-hidden />
                  <span className="wf-lines__name">
                    <b>{e.actor === 'sistema' ? 'O site' : e.actor}</b>{' '}
                    {actionPt(e.action, e.metadata)}
                    {e.about && e.about !== e.actor ? <>: {e.about}</> : null}
                    <details>
                      <summary>Detalhes{place ? <> de {place.label}</> : null}</summary>
                      <code>
                        {e.action} · {e.targetType} {e.targetId ?? ''} {JSON.stringify(e.metadata)}
                      </code>
                    </details>
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      {page.entries.length ? null : <Empty>Nada com esses filtros.</Empty>}
      {page.next ? (
        <div className="wf-bar">
          <button
            type="button"
            className="wf-btn wf-btn--ghost wf-btn--sm"
            disabled={busy}
            onClick={() => void load(who, area, page.next!)}
          >
            {busy ? 'Buscando…' : 'Mostrar mais antigos'}
          </button>
        </div>
      ) : null}
      <p className="wf-empty">
        O histórico não guarda e-mail, IP nem dados de pagamento. Todo dia, às 3:30, o site confere
        se alguma linha foi mexida.
      </p>
    </div>
  );
}
