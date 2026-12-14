'use client';
import { useId, useState } from 'react';
import {
  assignNomineeIds,
  expectedNominees,
  nomineeLines,
  type OscarNominee,
  type OscarsBoard,
  OSCAR_CATEGORIES,
  parseNomineeLines,
  randomNomineeId,
} from '@/lib/oscars';
import { adminFetch } from '@/lib/passkey-client';

type View = { board: OscarsBoard; version: string | null };
/** `saved`: the nominees as last saved, so the lines keep their ids (and the guesses on them) */
type Row = { key: string; name: string; note: string; lines: string; saved: OscarNominee[] };
type Toast = { ok: boolean; text: string } | null;

const toRows = (b: OscarsBoard): Row[] =>
  b.categories.map((c) => ({
    key: c.key,
    name: c.name,
    note: c.note ?? '',
    lines: nomineeLines(c.nominees),
    saved: c.nominees,
  }));

/** The lines with the winner moved to `winner` (an index), or no winner when null. */
function withWinner(lines: string, winner: number | null): string {
  return nomineeLines(parseNomineeLines(lines).map((n, i) => ({ ...n, winner: i === winner })));
}

/** <input type="datetime-local"> in Brasília time (fixed −03:00, no DST since 2019) ↔ ISO. */
const toLocal = (iso: string) =>
  new Date(Date.parse(iso) - 3 * 3_600_000).toISOString().slice(0, 16);
const fromLocal = (local: string) => new Date(`${local}:00-03:00`).toISOString();

/**
 * Admin › Oscar (2026-12-12): the ceremony's date, the nominations day, and every category with
 * its contenders, one per line ("Nome — Filme"; a leading "*" marks the winner, or pick it in
 * "Vencedor", 2026-12-13). Lines keep the ids of the nominees they were, so viewers' guesses
 * survive a fixed typo or a reordered list. One save writes
 * the whole board; if someone else saved in the meantime, it asks for a reload instead of
 * overwriting their work.
 */
export function OscarsPanel({ initial }: { initial: View }) {
  const id = useId();
  const [version, setVersion] = useState(initial.version);
  const [edition, setEdition] = useState(String(initial.board.edition));
  const [ceremony, setCeremony] = useState(toLocal(initial.board.ceremonyAt));
  const [nominations, setNominations] = useState(initial.board.nominationsOn);
  const [rows, setRows] = useState<Row[]>(toRows(initial.board));
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<Toast>(null);

  const setRow = (i: number, patch: Partial<Row>) =>
    setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setToast(null);
    const r = await adminFetch<View>('/api/v1/admin/oscars', {
      method: 'PUT',
      body: {
        version,
        board: {
          edition: Number(edition) || 99,
          ceremonyAt: fromLocal(ceremony),
          nominationsOn: nominations,
          categories: rows.map((row) => ({
            key: row.key,
            name: row.name,
            note: row.note.trim() || null,
            nominees: assignNomineeIds(row.saved, parseNomineeLines(row.lines), randomNomineeId),
          })),
        },
      },
    });
    setBusy(false);
    if (r.ok) {
      setVersion(r.data.version);
      setRows(toRows(r.data.board));
      setToast({ ok: true, text: 'Quadro do Oscar salvo. Já está na página /oscar.' });
    } else {
      const first = r.problem.errors?.[0]?.message;
      setToast({ ok: false, text: first ? `${r.problem.detail} ${first}` : r.problem.detail });
    }
  }

  const parsed = rows.map((r) => parseNomineeLines(r.lines));
  const missing = OSCAR_CATEGORIES.filter((c) => !rows.some((r) => r.key === c.key));

  return (
    <form className="wf-ops-card wf-oscars-admin" onSubmit={save} aria-labelledby={`${id}-h`}>
      <h2 id={`${id}-h`}>Cerimônia e categorias</h2>
      <p className="wf-muted m-0 text-sm">
        Um indicado por linha. Para pessoas e canções, separe o filme com um travessão:{' '}
        <code>Fernanda Torres — Ainda Estou Aqui</code>. Comece a linha com <code>*</code> para
        marcar o vencedor, ou escolha em “Vencedor”. São 5 indicados por categoria (10 em Melhor
        filme). Categoria sem indicados mostra “Indicados em …” com o dia abaixo. Os palpites do
        público fecham na hora da cerimônia, e cada categoria fecha quando você marca o vencedor.
      </p>
      {toast ? (
        <p role="status" className={toast.ok ? 'wf-toast wf-toast--ok' : 'wf-toast wf-toast--err'}>
          {toast.text}
        </p>
      ) : null}
      <div className="wf-oscars-admin__top">
        <fieldset className="wf-oscars-admin__dates" disabled={busy}>
          <legend className="sr-only">Datas</legend>
          <label className="wf-field">
            <span>Edição</span>
            <input
              className="wf-input"
              type="number"
              min={1}
              max={200}
              value={edition}
              onChange={(e) => setEdition(e.target.value)}
            />
          </label>
          <label className="wf-field">
            <span>Cerimônia (horário de Brasília)</span>
            <input
              className="wf-input"
              type="datetime-local"
              required
              value={ceremony}
              onChange={(e) => setCeremony(e.target.value)}
            />
          </label>
          <label className="wf-field">
            <span>Anúncio dos indicados</span>
            <input
              className="wf-input"
              type="date"
              required
              value={nominations}
              onChange={(e) => setNominations(e.target.value)}
            />
          </label>
        </fieldset>
        {/* 2026-12-12: in the dates row, on the right, and it stays there (no longer sticky) */}
        <div className="wf-oscars-admin__save">
          <button type="submit" className="wf-btn wf-btn--neon" disabled={busy}>
            {busy ? 'Salvando…' : 'Salvar quadro do Oscar'}
          </button>
        </div>
      </div>
      <div className="wf-oscars-admin__list">
        {rows.map((row, i) => (
          <fieldset key={row.key} className="wf-oscars-admin__cat" disabled={busy}>
            <legend className="sr-only">{row.name}</legend>
            <label className="wf-field">
              <span>Categoria</span>
              <input
                className="wf-input"
                value={row.name}
                maxLength={80}
                required
                onChange={(e) => setRow(i, { name: e.target.value })}
              />
            </label>
            <label className="wf-field">
              <span>Observação (opcional)</span>
              <input
                className="wf-input"
                value={row.note}
                maxLength={80}
                placeholder="Ex.: Pré-lista de 15 filmes"
                onChange={(e) => setRow(i, { note: e.target.value })}
              />
            </label>
            <label className="wf-field wf-oscars-admin__lines">
              <span>
                Indicados ({parsed[i]!.length} de {expectedNominees(row.key)})
              </span>
              <textarea
                className="wf-input"
                rows={5}
                value={row.lines}
                onChange={(e) => setRow(i, { lines: e.target.value })}
              />
            </label>
            {parsed[i]!.length ? (
              <label className="wf-field">
                <span>Vencedor</span>
                <select
                  className="wf-input"
                  value={String(parsed[i]!.findIndex((n) => n.winner))}
                  onChange={(e) => {
                    const w = Number(e.target.value);
                    setRow(i, { lines: withWinner(row.lines, w < 0 ? null : w) });
                  }}
                >
                  <option value="-1">Ainda não anunciado</option>
                  {parsed[i]!.map((n, j) => (
                    <option key={j} value={j}>
                      {n.work ? `${n.name} — ${n.work}` : n.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
          </fieldset>
        ))}
      </div>
      {missing.length ? (
        <p className="wf-muted text-sm">Fora do quadro: {missing.map((m) => m.name).join(', ')}.</p>
      ) : null}
    </form>
  );
}
