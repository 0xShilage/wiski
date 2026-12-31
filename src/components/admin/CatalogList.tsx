'use client';

import { useState } from 'react';
import { NoticeLine } from '@/components/panel/Colors';
import { useNotice } from '@/components/panel/records';
import { formatBRL } from '@/lib/catalog/pricing';
import {
  canArchive,
  filterTitles,
  hasOpenCampaign,
  SITUATIONS,
  type Situation,
} from '@/lib/catalog/list';
import { adminFetch } from '@/lib/passkey-client';
import type { ColorId } from '@/lib/panel/colors';
import { KIND_UI, STATE_LABEL, tileState, type AdminListItem, type Kind } from './types';

const KIND_ONE: Record<Kind, string> = {
  MOVIE: 'Filme',
  SERIES: 'Série',
  FRANCHISE: 'Franquia',
  ANIME: 'Anime',
};
const STATE_COLOR: Record<string, ColorId> = {
  ACTIVE: 'lavanda',
  RESERVED: 'ambar',
  SPONSORED: 'verde',
  FUNDED: 'verde',
  PAUSED: 'coral',
  WATCHED: 'claro',
  DRAFT: 'azul',
  SCHEDULED: 'azul',
};
const dayMonth = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  day: 'numeric',
  month: 'numeric',
});

/**
 * Catálogo › Títulos as one list (2026-12-24): every kind together, filtered by type, situation
 * and what is missing, with changes for several titles at once. Each change is the same request
 * the editor makes, one title after the other; the ones the server refuses stay marked.
 */
export function CatalogList({
  items,
  selectedId,
  onOpen,
  onChanged,
}: {
  items: AdminListItem[];
  selectedId: string | null;
  onOpen: (id: string, kind: Kind) => void;
  onChanged: () => Promise<void>;
}) {
  const { notice, say, fail, clear } = useNotice();
  const [kind, setKind] = useState<Kind | null>(null);
  const [situation, setSituation] = useState<Situation>('todos');
  const [find, setFind] = useState('');
  const [marked, setMarked] = useState<string[]>([]);
  const [goal, setGoal] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const shown = filterTitles(items, { kind, situation, find });
  const picked = items.filter((i) => marked.includes(i.id));
  const campaigns = picked.filter(hasOpenCampaign);
  const archivable = picked.filter(canArchive);
  const allShown = shown.length > 0 && shown.every((i) => marked.includes(i.id));

  async function each(
    list: AdminListItem[],
    path: (i: AdminListItem) => string,
    body: unknown,
    done: (n: number) => string,
  ) {
    setBusy(true);
    clear();
    const refused: { id: string; why: string }[] = [];
    let ok = 0;
    for (const i of list) {
      const r = await adminFetch(path(i), { method: 'POST', body });
      if (r.ok) ok++;
      else {
        refused.push({
          id: i.id,
          why: `${i.title}: ${r.problem.errors?.[0]?.message ?? r.problem.detail}`,
        });
      }
    }
    await onChanged();
    setBusy(false);
    setGoal(null);
    setMarked(refused.map((r) => r.id));
    if (refused.length) {
      fail(
        `${ok ? `${done(ok)} ` : ''}${refused.length === 1 ? 'Um ficou' : `${refused.length} ficaram`} como estava${refused.length === 1 ? '' : 'm'}. ${refused[0]!.why}`,
      );
    } else say(done(ok));
  }
  const n = (x: number) => (x === 1 ? '1 título' : `${x} títulos`);

  return (
    <div className="wf-stack wf-tlist">
      <NoticeLine notice={notice} />
      <div className="wf-achips" role="group" aria-label="Tipo">
        <button type="button" aria-pressed={kind === null} onClick={() => setKind(null)}>
          Todos
        </button>
        {(Object.keys(KIND_ONE) as Kind[]).map((k) => (
          <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}>
            {KIND_UI[k].many}
          </button>
        ))}
      </div>
      <div className="wf-achips" role="group" aria-label="Situação">
        {SITUATIONS.map((s) => (
          <button
            key={s.id}
            type="button"
            aria-pressed={situation === s.id}
            onClick={() => setSituation(s.id)}
          >
            {s.label}
          </button>
        ))}
      </div>
      <input
        type="search"
        className="wf-input"
        aria-label="Buscar no catálogo"
        placeholder="Buscar pelo nome"
        autoComplete="off"
        maxLength={60}
        value={find}
        onChange={(e) => setFind(e.target.value)}
      />
      {picked.length ? (
        <div className="wf-tlist__acts" role="group" aria-label="Mudar os marcados">
          <b>
            {n(picked.length)} {picked.length === 1 ? 'marcado' : 'marcados'}
          </b>
          {campaigns.length ? (
            <>
              <button
                type="button"
                className="wf-btn wf-btn--sm wf-btn--ghost"
                disabled={busy}
                onClick={() =>
                  void each(
                    campaigns,
                    (i) => `/api/v1/admin/campaigns/${i.id}/extend`,
                    { days: 7 },
                    (x) => `${n(x)} com mais 7 dias.`,
                  )
                }
              >
                Mais 7 dias
              </button>
              <button
                type="button"
                className="wf-btn wf-btn--sm wf-btn--ghost"
                aria-expanded={goal !== null}
                onClick={() => setGoal(goal === null ? '' : null)}
              >
                Baixar a meta
              </button>
            </>
          ) : null}
          {archivable.length ? (
            <button
              type="button"
              className="wf-btn wf-btn--sm wf-btn--ghost"
              disabled={busy}
              onClick={() => {
                const names = archivable.map((i) => i.title).join(', ');
                if (
                  !window.confirm(
                    `Tirar do ar ${n(archivable.length)}? ${names}. Quem sai do ar não entra na fila.`,
                  )
                )
                  return;
                void each(
                  archivable,
                  (i) => `/api/v1/admin/catalog/items/${i.id}/replace`,
                  { replacementId: null },
                  (x) => (x === 1 ? '1 título fora do ar.' : `${x} títulos fora do ar.`),
                );
              }}
            >
              Tirar do ar
            </button>
          ) : null}
          <button type="button" className="wf-linkbtn" onClick={() => setMarked([])}>
            Limpar
          </button>
          {goal !== null ? (
            <form
              className="wf-quick"
              onSubmit={(e) => {
                e.preventDefault();
                const reais = Number(goal);
                if (!Number.isInteger(reais) || reais < 5) {
                  fail('Escreva a meta em reais inteiros, a partir de 5.');
                  return;
                }
                void each(
                  campaigns,
                  (i) => `/api/v1/admin/campaigns/${i.id}/goal`,
                  { goalCents: reais * 100 },
                  (x) => `${n(x)} com a meta em ${formatBRL(reais * 100)}.`,
                );
              }}
            >
              <input
                className="wf-input"
                inputMode="numeric"
                aria-label="Meta nova, em reais"
                placeholder="Meta nova, em reais"
                value={goal}
                onChange={(e) => setGoal(e.target.value.replace(/\D/g, '').slice(0, 6))}
              />
              <button type="submit" className="wf-btn wf-btn--neon wf-btn--sm" disabled={busy}>
                Baixar
              </button>
            </form>
          ) : null}
        </div>
      ) : (
        <p className="wf-empty">Marque um ou mais títulos para mudar todos de uma vez.</p>
      )}
      {shown.length ? (
        <table className="wf-table2 wf-tlist__table">
          <thead>
            <tr>
              <td>
                <input
                  type="checkbox"
                  className="wf-tick"
                  aria-label="Marcar todos os da lista"
                  checked={allShown}
                  onChange={() =>
                    setMarked(
                      allShown
                        ? marked.filter((id) => !shown.some((i) => i.id === id))
                        : [...new Set([...marked, ...shown.map((i) => i.id)])],
                    )
                  }
                />
              </td>
              <th scope="col">Título</th>
              <th scope="col">Situação</th>
              <th scope="col">Andamento</th>
              <th scope="col">Falta algo</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((i) => {
              const state = tileState(i);
              return (
                <tr key={i.id} className={i.id === selectedId ? 'is-on' : undefined}>
                  <td>
                    <input
                      type="checkbox"
                      className="wf-tick"
                      aria-label={`Marcar ${i.title}`}
                      checked={marked.includes(i.id)}
                      onChange={() =>
                        setMarked(
                          marked.includes(i.id)
                            ? marked.filter((x) => x !== i.id)
                            : [...marked, i.id],
                        )
                      }
                    />
                  </td>
                  <th scope="row">
                    <button
                      type="button"
                      className="wf-lines__name"
                      aria-current={i.id === selectedId ? 'true' : undefined}
                      onClick={() => onOpen(i.id, i.kind)}
                    >
                      {i.title}
                      <small>
                        {KIND_ONE[i.kind]}
                        {i.year ? `, ${i.year}` : ''}
                        {i.seasonsLabel ? `, ${i.seasonsLabel}` : ''}
                      </small>
                    </button>
                  </th>
                  <td>
                    <span className="wf-state" data-cor={STATE_COLOR[state] ?? 'claro'}>
                      {state === 'WATCHED' ? 'Assistido' : (STATE_LABEL[state] ?? state)}
                    </span>
                  </td>
                  <td>
                    {i.campaign ? (
                      <>
                        {formatBRL(i.campaign.raisedCents)} de {formatBRL(i.campaign.goalCents)}
                        {hasOpenCampaign(i) ? (
                          <small> até {dayMonth.format(new Date(i.campaign.deadlineAt))}</small>
                        ) : null}
                      </>
                    ) : i.slot && i.status === 'ACTIVE' ? (
                      `Vaga ${i.slot}`
                    ) : null}
                  </td>
                  <td>
                    {i.missing.length ? (
                      <span
                        className="wf-state"
                        data-cor="ambar"
                        title={i.missing.map((m) => m.message).join(' ')}
                      >
                        {i.missing.length === 1
                          ? i.missing[0]!.message
                          : `${i.missing.length} itens`}
                      </span>
                    ) : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : (
        <p className="wf-empty">Nenhum título com esses filtros.</p>
      )}
    </div>
  );
}
