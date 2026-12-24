'use client';
import { useId, useRef, useState } from 'react';
import { isEpisodic } from '@/lib/catalog/kinds';
import { MediaPicture } from '@/components/media/MediaPicture';
import type { Picture } from '@/lib/media';
import { fits as fitInOrder } from '@/lib/live/fill';
import { adminFetch } from '@/lib/passkey-client';
import { MediaDrop } from './MediaDrop';
import {
  fmtDateTime,
  fromLocalInput,
  toLocalInput,
  type AgendaEntry,
  type AgendaSession,
} from '@/lib/admin/types';
import { searchQueue, sortQueue, type QueueSort } from '@/lib/admin/agenda-sort';
import { formatRuntime } from '@/lib/catalog/pricing';
import { episodesLabel, minutesPerEpisode } from '@/lib/live/segments';
import type { StaffRole } from '@/lib/roles';
import {
  coversDay,
  DAY_OFF_LABEL,
  dayOffRange,
  saoPauloDay,
  type DayOff,
  type DayOffReason,
} from '@/lib/live/days-off';

type Data = { sessions: AgendaSession[]; queue: AgendaEntry[]; daysOff: DayOff[] };
type OffForm = { startsOn: string; endsOn: string; reason: DayOffReason; note: string };

const STATUS_PT = {
  PLANNED: 'Planejada',
  LIVE: 'Ao vivo',
  DONE: 'Encerrada',
  CANCELLED: 'Cancelada',
};
const TIER_PT = { topo: 'Topo da fila', prioridade: 'Prioridade' } as const;
const SCHEDULE = '/api/v1/admin/schedule';

/** Tomorrow at 20:00 (Brasília) as a datetime-local value — the usual live time. */
function tomorrowAt20() {
  return toLocalInput(new Date(Date.now() + 86_400_000).toISOString()).slice(0, 11) + '20:00';
}

const dayFmt = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  timeZone: 'America/Sao_Paulo',
});
const dayShort = (iso: string) => dayFmt.format(new Date(iso));

type PartForm = {
  sessionId: string;
  season: string;
  from: string;
  to: string;
  film: string;
  minutes: string;
  minutesTouched: boolean;
  atStart: boolean;
  note: string;
};
type EventForm = {
  title: string;
  minutes: string;
  atStart: boolean;
  note: string;
  posterId: string | null;
  poster: Picture | null;
};

/** First guess for the next part: the episode after the last one booked, or the next film. */
function nextPart(e: AgendaEntry, sessionId: string): PartForm {
  const plan = e.plan;
  const parts = e.parts ?? [];
  const isSeries = isEpisodic(e.item?.kind);
  let season = 1;
  let from = 1;
  let film = plan?.films[0]?.position ?? 1;
  if (isSeries) {
    const last = [...parts].reverse().find((p) => p.season && p.episodeTo);
    if (last?.season && last.episodeTo) {
      season = last.season;
      from = last.episodeTo + 1;
    }
  } else if (plan) {
    const used = new Set(parts.map((p) => p.film));
    film = plan.films.find((f) => !used.has(f.position))?.position ?? film;
  }
  const to = isSeries ? from + 2 : from;
  return {
    sessionId,
    season: String(season),
    from: String(from),
    to: String(to),
    film: String(film),
    minutes: String(guessMinutes(e, { from, to, film })),
    minutesTouched: false,
    atStart: false,
    note: '',
  };
}

function guessMinutes(e: AgendaEntry, p: { from: number; to: number; film: number }): number {
  const plan = e.plan;
  if (!plan) return 60;
  if (isEpisodic(e.item?.kind)) {
    const n = Math.max(1, p.to - p.from + 1);
    return Math.min(1440, n * minutesPerEpisode(plan));
  }
  return plan.films.find((f) => f.position === p.film)?.runtimeMinutes || 120;
}

/**
 * Agenda da live (Phase 4): the queue of paid movies and funded campaigns on the left, the
 * sessions on the right. Every button sends the version the moderator saw; if someone else moved
 * first the server says so and the board reloads.
 * 2026-11-04: a funded series is booked a few episodes at a time ("Agendar episódios"), a
 * franchise one film at a time, and stays in the queue until its last part is marked "fim da
 * série"; any session can also carry a custom event ("Jogando com os Viewers").
 * 2026-11-09: ↑/↓ put a session's entries in any order, an event can have a poster, and
 * "Limpar encerradas e canceladas" hides the sessions that are over.
 * 2026-11-13: an entry that hasn't started moves straight to another live ("Mover para…", or
 * dragged onto the other live's card), and "Dias sem live" marks days off for the Cronograma.
 */
export function AgendaBoard({
  initial,
  liveOnly = false,
}: {
  initial: Data;
  role: StaffRole;
  /** Admin › Modo ao vivo (2026-12-19): only the live that's on (else the next one), no forms,
   *  no Fila — the same buttons and API as here */
  liveOnly?: boolean;
}) {
  const id = useId();
  const [data, setData] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);
  const [pick, setPick] = useState<Record<string, string>>({});
  const [sort, setSort] = useState<QueueSort>('fila');
  const [find, setFind] = useState('');
  const [form, setForm] = useState(() => ({ startsAt: tomorrowAt20(), capacity: '240', note: '' }));
  const [part, setPart] = useState<{ entry: AgendaEntry; form: PartForm } | null>(null);
  const [event, setEvent] = useState<{ sessionId: string; form: EventForm } | null>(null);
  const [posterFor, setPosterFor] = useState<string | null>(null);
  const [postpone, setPostpone] = useState<{
    sessionId: string;
    days: number;
    cascade: boolean;
  } | null>(null);
  const [moveTo, setMoveTo] = useState<Record<string, string>>({});
  const [dragging, setDragging] = useState<{ entry: AgendaEntry; from: string } | null>(null);
  // the drop targets read the dragged entry here: their handlers exist before React re-renders
  const dragRef = useRef<{ entry: AgendaEntry; from: string } | null>(null);
  const [dropOn, setDropOn] = useState<{ id: string; fits: boolean } | null>(null);
  const [off, setOff] = useState<OffForm>(() => ({
    startsOn: saoPauloDay(new Date(Date.now() + 86_400_000)),
    endsOn: '',
    reason: 'FOLGA',
    note: '',
  }));

  const upcoming = data.sessions.filter((s) => s.status === 'PLANNED' || s.status === 'LIVE');
  const onAir = data.sessions.filter((s) => s.status === 'LIVE');
  const shown = liveOnly
    ? onAir.length
      ? onAir
      : upcoming
          .filter((s) => !s.stale)
          .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))
          .slice(0, 1)
    : data.sessions;

  async function reload() {
    const r = await adminFetch<Data>('/api/v1/admin/live');
    if (r.ok) setData(r.data);
  }

  async function run(
    label: string,
    path: string,
    method: 'POST' | 'PATCH' | 'DELETE',
    body: unknown,
  ): Promise<boolean> {
    setBusy(true);
    setToast(null);
    const r = await adminFetch(path, body === undefined ? { method } : { method, body });
    setBusy(false);
    setToast(r.ok ? { ok: true, text: `${label}: feito.` } : { ok: false, text: r.problem.detail });
    await reload();
    return r.ok;
  }

  /** "Encher com a Fila" (2026-12-24): one by one, in order; stops at the first refusal. */
  async function fillFromQueue(s: (typeof data.sessions)[number]) {
    const { take } = fitInOrder(
      data.queue,
      s.capacityMinutes - s.bookedMinutes,
      (e) => !(e.kind === 'CAMPAIGN' && e.item?.kind !== 'MOVIE'),
    );
    if (!take.length) {
      setToast({ ok: false, text: 'Nada da Fila cabe no tempo que sobra nesta live.' });
      return;
    }
    const names = take.map((e) => e.item?.title ?? 'Evento');
    if (!window.confirm(`Pôr nesta live, na ordem da Fila: ${names.join(', ')}?`)) return;
    setBusy(true);
    setToast(null);
    let done = 0;
    let problem: string | null = null;
    for (const e of take) {
      const r = await adminFetch(SCHEDULE, {
        method: 'POST',
        body: { action: 'add', target: target(e), sessionId: s.id },
      });
      if (!r.ok) {
        problem = r.problem.detail;
        break;
      }
      done++;
    }
    setBusy(false);
    const count = done === 1 ? '1 título entrou' : `${done} títulos entraram`;
    setToast(
      problem
        ? { ok: false, text: `${count} na live. ${problem}` }
        : { ok: true, text: `${count} na live.` },
    );
    await reload();
  }

  /**
   * "Adiar" (2026-11-10): N days later, this live alone or this one and every planned live after
   * it (Iara missed 10/11 → 10/11 goes to 11/11, 11/11 to 12/11, …).
   */
  function postponeForm(
    s: (typeof data.sessions)[number],
    p: { sessionId: string; days: number; cascade: boolean },
  ) {
    const following = data.sessions.filter(
      (x) => x.status === 'PLANNED' && x.id !== s.id && x.startsAt >= s.startsAt,
    ).length;
    const moved = new Date(new Date(s.startsAt).getTime() + p.days * 86_400_000).toISOString();
    return (
      <div
        className="wf-postpone"
        role="group"
        aria-label={`Adiar a live de ${fmtDateTime(s.startsAt)}`}
      >
        <label className="wf-field" htmlFor={`${id}-pp-days`}>
          <span>Adiar por</span>
          <select
            id={`${id}-pp-days`}
            className="wf-input"
            value={p.days}
            onChange={(e) => setPostpone({ ...p, days: Number(e.target.value) })}
          >
            {[1, 2, 3, 4, 5, 6, 7, 14].map((n) => (
              <option key={n} value={n}>
                {n} {n === 1 ? 'dia' : 'dias'}
              </option>
            ))}
          </select>
        </label>
        <fieldset className="wf-postpone__which">
          <legend className="sr-only">Quais lives</legend>
          <label className="wf-check">
            <input
              type="radio"
              name={`${id}-pp-which`}
              checked={p.cascade}
              onChange={() => setPostpone({ ...p, cascade: true })}
            />
            <span>
              Esta e as seguintes ({following + 1} {following ? 'lives' : 'live'})
            </span>
          </label>
          <label className="wf-check">
            <input
              type="radio"
              name={`${id}-pp-which`}
              checked={!p.cascade}
              onChange={() => setPostpone({ ...p, cascade: false })}
            />
            <span>Só esta</span>
          </label>
        </fieldset>
        <p className="wf-hint m-0">
          {fmtDateTime(s.startsAt)} → <strong>{fmtDateTime(moved)}</strong>
          {p.cascade && following
            ? `; as outras ${following} também andam ${p.days} ${p.days === 1 ? 'dia' : 'dias'}.`
            : '.'}{' '}
          O que está agendado vai junto.
        </p>
        <div className="wf-ops-actions">
          <button
            type="button"
            className="wf-btn wf-btn--sm wf-btn--neon"
            disabled={busy}
            onClick={() => {
              void run('Agenda adiada', `/api/v1/admin/sessions/${s.id}/postpone`, 'POST', {
                expectedVersion: s.version,
                days: p.days,
                cascade: p.cascade,
              }).then((ok) => {
                if (ok) setPostpone(null);
              });
            }}
          >
            Adiar
          </button>
          <button type="button" className="wf-linkbtn text-xs" onClick={() => setPostpone(null)}>
            Voltar
          </button>
        </div>
      </div>
    );
  }

  const target = (e: AgendaEntry) => ({ kind: e.kind, id: e.id, expectedVersion: e.version });
  const keyOf = (e: AgendaEntry) => `${e.kind}:${e.id}`;
  const past = data.sessions.filter((s) => s.status === 'DONE' || s.status === 'CANCELLED');

  /** ↑ / ↓ (2026-11-09): swap an entry with its neighbour and send the whole new order. */
  function move(s: AgendaSession, i: number, by: -1 | 1) {
    const keys = s.entries.map(keyOf);
    const j = i + by;
    if (j < 0 || j >= keys.length) return;
    [keys[i], keys[j]] = [keys[j]!, keys[i]!];
    void run('Ordem salva', `/api/v1/admin/sessions/${s.id}/order`, 'POST', {
      expectedVersion: s.version,
      entries: keys,
    });
  }

  function orderButtons(e: AgendaEntry, s: AgendaSession, i: number) {
    if (s.status === 'CANCELLED' || s.entries.length < 2) return null;
    const name = titleOf(e);
    return (
      <span className="wf-ops-order">
        <button
          type="button"
          className="wf-iconbtn"
          disabled={busy || i === 0}
          onClick={() => move(s, i, -1)}
          aria-label={`Subir “${name}”`}
          title="Subir"
        >
          ↑
        </button>
        <button
          type="button"
          className="wf-iconbtn"
          disabled={busy || i === s.entries.length - 1}
          onClick={() => move(s, i, 1)}
          aria-label={`Descer “${name}”`}
          title="Descer"
        >
          ↓
        </button>
      </span>
    );
  }
  const titleOf = (e: AgendaEntry) => e.item?.title ?? e.segment?.label ?? '';
  const found = searchQueue(sortQueue(data.queue, sort), find);

  function sessionPicker(e: AgendaEntry) {
    return (
      <>
        <label className="sr-only" htmlFor={`${id}-${e.id}`}>
          Sessão para {titleOf(e)}
        </label>
        <select
          id={`${id}-${e.id}`}
          value={pick[e.id] ?? ''}
          onChange={(ev) => setPick({ ...pick, [e.id]: ev.target.value })}
        >
          <option value="">Escolher sessão…</option>
          {upcoming.map((x) => (
            <option key={x.id} value={x.id}>
              {fmtDateTime(x.startsAt)} · livre {x.capacityMinutes - x.bookedMinutes} min
            </option>
          ))}
        </select>
      </>
    );
  }

  // ── "Mover para outra live" (2026-11-13) ──
  const open = (x: AgendaSession) => x.status === 'PLANNED' || x.status === 'LIVE';
  /** A series or franchise campaign books parts; a crowdfunded movie (2026-12-18) goes whole. */
  const inParts = (e: AgendaEntry) => e.kind === 'CAMPAIGN' && e.item?.kind !== 'MOVIE';
  const fits = (e: AgendaEntry, x: AgendaSession) =>
    x.capacityMinutes - x.bookedMinutes >= (inParts(e) ? 0 : e.runtimeMinutes);
  /** Scheduled, not on screen, not watched, and there is another live to take it. */
  function movable(e: AgendaEntry, s: AgendaSession) {
    if (!open(s) || e.status !== 'SCHEDULED') return false;
    if (!e.segment && e.item && s.nowItemId === e.item.id && !s.playing?.segment) return false;
    return upcoming.some((x) => x.id !== s.id);
  }
  function moveEntry(e: AgendaEntry, to: AgendaSession) {
    void run(`Movido para ${fmtDateTime(to.startsAt)}`, SCHEDULE, 'POST', {
      action: 'move',
      target: target(e),
      sessionId: to.id,
    }).then((ok) => {
      if (ok) setMoveTo((m) => ({ ...m, [e.id]: '' }));
    });
  }
  function movePicker(e: AgendaEntry, s: AgendaSession) {
    if (!movable(e, s)) return null;
    const others = upcoming.filter((x) => x.id !== s.id);
    const chosen = others.find((x) => x.id === moveTo[e.id]);
    return (
      <span className="wf-ops-move">
        <label className="sr-only" htmlFor={`${id}-mv-${e.id}`}>
          Mover “{titleOf(e)}” para outra live
        </label>
        <select
          id={`${id}-mv-${e.id}`}
          value={moveTo[e.id] ?? ''}
          onChange={(ev) => setMoveTo({ ...moveTo, [e.id]: ev.target.value })}
        >
          <option value="">Mover para…</option>
          {others.map((x) => (
            <option key={x.id} value={x.id} disabled={!fits(e, x)}>
              {fmtDateTime(x.startsAt)} · livre {Math.max(0, x.capacityMinutes - x.bookedMinutes)}{' '}
              min{fits(e, x) ? '' : ' (não cabe)'}
            </option>
          ))}
        </select>
        {chosen ? (
          <button
            type="button"
            className="wf-btn wf-btn--sm wf-btn--ghost"
            disabled={busy}
            onClick={() => moveEntry(e, chosen)}
          >
            Mover
          </button>
        ) : null}
      </span>
    );
  }
  /** Drag an entry onto another live's card (the picker does the same without a mouse). */
  function dragProps(e: AgendaEntry, s: AgendaSession) {
    if (!movable(e, s)) return {};
    return {
      draggable: true,
      onDragStart: (ev: React.DragEvent) => {
        ev.dataTransfer.effectAllowed = 'move';
        ev.dataTransfer.setData('text/plain', titleOf(e));
        dragRef.current = { entry: e, from: s.id };
        setDragging(dragRef.current);
      },
      onDragEnd: () => {
        dragRef.current = null;
        setDragging(null);
        setDropOn(null);
      },
    };
  }
  function dropProps(x: AgendaSession) {
    if (!open(x)) return {};
    /** the entry being dragged, when this live can take it (another live; null otherwise) */
    const incoming = () => {
      const d = dragRef.current;
      return d && d.from !== x.id ? d : null;
    };
    return {
      onDragOver: (ev: React.DragEvent) => {
        const d = incoming();
        if (!d) return;
        const ok = fits(d.entry, x);
        if (ok) {
          ev.preventDefault();
          ev.dataTransfer.dropEffect = 'move';
        }
        if (dropOn?.id !== x.id || dropOn.fits !== ok) setDropOn({ id: x.id, fits: ok });
      },
      onDragLeave: (ev: React.DragEvent) => {
        if (!ev.currentTarget.contains(ev.relatedTarget as Node | null)) setDropOn(null);
      },
      onDrop: (ev: React.DragEvent) => {
        const d = incoming();
        if (!d) return;
        ev.preventDefault();
        dragRef.current = null;
        setDragging(null);
        setDropOn(null);
        if (fits(d.entry, x)) moveEntry(d.entry, x);
      },
    };
  }
  const rowClass = (e: AgendaEntry, base: string) =>
    dragging && dragging.entry.kind === e.kind && dragging.entry.id === e.id
      ? `${base} is-dragging`
      : base;

  // ── "Dias sem live" (2026-11-13) ──
  const offOn = (iso: string) => data.daysOff.find((o) => coversDay(o, saoPauloDay(iso)));
  function daysOffCard() {
    return (
      <section className="wf-ops-card" aria-labelledby={`${id}-off`}>
        <h2 id={`${id}-off`}>Dias sem live</h2>
        <p className="wf-muted text-xs">
          Folga, viagem ou outro motivo: fica só aqui na Agenda, para a equipe não marcar live
          nesses dias. Um dia ou vários seguidos (até 31).
        </p>
        {data.daysOff.length ? (
          <ul className="wf-dayoff-list">
            {data.daysOff.map((o) => {
              const clash = upcoming.filter((x) => coversDay(o, saoPauloDay(x.startsAt)));
              return (
                <li key={o.id}>
                  <div className="wf-dayoff-list__main">
                    <span className="wf-ops-row__title">
                      {DAY_OFF_LABEL[o.reason]} · {dayOffRange(o)}
                    </span>
                    {o.note ? <span className="text-xs">“{o.note}”</span> : null}
                    {clash.length ? (
                      <span className="wf-pill wf-pill--warn">
                        Tem live planejada: {clash.map((x) => fmtDateTime(x.startsAt)).join(', ')}
                      </span>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    className="wf-linkbtn text-xs"
                    disabled={busy}
                    onClick={() =>
                      void run(
                        'Dia sem live removido',
                        `/api/v1/admin/days-off/${o.id}`,
                        'DELETE',
                        undefined,
                      )
                    }
                  >
                    Tirar
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="wf-muted text-sm">Nenhum dia sem live marcado.</p>
        )}
        <form
          className="wf-ops-form"
          aria-label="Marcar dia sem live"
          onSubmit={(ev) => {
            ev.preventDefault();
            void run('Dia sem live marcado', '/api/v1/admin/days-off', 'POST', {
              startsOn: off.startsOn,
              ...(off.endsOn && off.endsOn !== off.startsOn ? { endsOn: off.endsOn } : {}),
              reason: off.reason,
              note: off.note.trim() || null,
            }).then((ok) => {
              if (ok) setOff({ ...off, endsOn: '', note: '' });
            });
          }}
        >
          <label className="wf-field" htmlFor={`${id}-off-from`}>
            <span>Dia</span>
            <input
              id={`${id}-off-from`}
              type="date"
              className="wf-input"
              value={off.startsOn}
              onChange={(e) => setOff({ ...off, startsOn: e.target.value })}
              required
            />
          </label>
          <label className="wf-field" htmlFor={`${id}-off-to`}>
            <span>Até (opcional, para vários dias)</span>
            <input
              id={`${id}-off-to`}
              type="date"
              className="wf-input"
              min={off.startsOn}
              value={off.endsOn}
              onChange={(e) => setOff({ ...off, endsOn: e.target.value })}
            />
          </label>
          <label className="wf-field" htmlFor={`${id}-off-why`}>
            <span>Motivo</span>
            <select
              id={`${id}-off-why`}
              className="wf-input"
              value={off.reason}
              onChange={(e) => setOff({ ...off, reason: e.target.value as DayOffReason })}
            >
              <option value="FOLGA">Folga</option>
              <option value="VIAGEM">Viagem</option>
              <option value="OUTRO">Outro (Sem live)</option>
            </select>
          </label>
          <label className="wf-field" htmlFor={`${id}-off-note`}>
            <span>Recado (opcional)</span>
            <input
              id={`${id}-off-note`}
              className="wf-input"
              maxLength={140}
              placeholder="Ex.: Volto na segunda com maratona!"
              value={off.note}
              onChange={(e) => setOff({ ...off, note: e.target.value })}
            />
          </label>
          <button type="submit" className="wf-btn wf-btn--neon" disabled={busy}>
            Marcar sem live
          </button>
        </form>
      </section>
    );
  }

  /** The queue row of a funded campaign: what was watched, what is booked, "Agendar …". */
  function campaignQueueRow(e: AgendaEntry) {
    const parts = e.parts ?? [];
    const done = parts.filter((p) => p.status === 'DONE');
    const booked = parts.filter((p) => p.status !== 'DONE');
    const series = isEpisodic(e.item?.kind);
    const noun = series ? 'episódios' : 'filme';
    const noFilms = !series && !e.plan?.films.length;
    return (
      <li key={`${e.kind}:${e.id}`} className="wf-ops-row">
        <div className="wf-ops-row__main">
          <span className="wf-ops-row__title">{titleOf(e)}</span>
          <span className="wf-muted text-xs">
            {series ? (e.item?.kind === 'ANIME' ? 'Anime' : 'Série') : 'Franquia'} · meta atingida ·
            fica na fila até o fim
          </span>
          {done.length ? (
            <span className="text-xs">Já foi: {done.map((p) => p.label).join(', ')}</span>
          ) : null}
          {booked.length ? (
            <span className="text-xs">
              Agendado: {booked.map((p) => `${p.label} (${dayShort(p.startsAt)})`).join(', ')}
            </span>
          ) : null}
        </div>
        <div className="wf-ops-actions wf-ops-actions--queue">
          {sessionPicker(e)}
          <button
            type="button"
            className="wf-btn wf-btn--sm wf-btn--neon"
            disabled={busy || !pick[e.id] || noFilms}
            title={noFilms ? 'Cadastre os filmes da franquia no catálogo' : undefined}
            onClick={() => setPart({ entry: e, form: nextPart(e, pick[e.id]!) })}
          >
            Agendar {noun}
          </button>
        </div>
        {done.length && e.item ? (
          // 2026-12-15: a series whose last part was marked plain "Concluído" stayed in the Fila
          // with no way out here (Fallout); this ends it like "Concluído · fim da série"
          <button
            type="button"
            className="wf-linkbtn text-xs"
            disabled={busy}
            onClick={() => {
              const what = series
                ? e.item?.kind === 'ANIME'
                  ? 'O anime fica como assistido'
                  : 'A série fica como assistida'
                : 'A franquia fica como assistida';
              if (
                window.confirm(
                  `Já terminou “${titleOf(e)}”? ${what}, sai da fila e as avaliações abrem.`,
                )
              ) {
                void run(
                  'Marcado como assistido',
                  `/api/v1/admin/catalog/items/${e.item!.id}/watched`,
                  'POST',
                  undefined,
                );
              }
            }}
          >
            Já terminou? Marcar o fim
          </button>
        ) : null}
        {part?.entry.id === e.id ? partForm(part.entry, part.form) : null}
      </li>
    );
  }

  function partForm(e: AgendaEntry, f: PartForm) {
    const series = isEpisodic(e.item?.kind);
    const films = e.plan?.films ?? [];
    const set = (patch: Partial<PartForm>) => {
      const next = { ...f, ...patch };
      if (!next.minutesTouched && !('minutes' in patch)) {
        next.minutes = String(
          guessMinutes(e, {
            from: Number(next.from) || 1,
            to: Number(next.to) || Number(next.from) || 1,
            film: Number(next.film) || 1,
          }),
        );
      }
      setPart({ entry: e, form: next });
    };
    const session = upcoming.find((s) => s.id === f.sessionId);
    const preview = series
      ? episodesLabel(
          Number(f.season) || 1,
          Number(f.from) || 1,
          Number(f.to) || Number(f.from) || 1,
        )
      : (films.find((x) => x.position === Number(f.film))?.title ?? '');
    return (
      <form
        className="wf-ops-form wf-ops-subform full"
        aria-label={`Agendar parte de ${titleOf(e)}`}
        onSubmit={(ev) => {
          ev.preventDefault();
          void run(series ? 'Episódios agendados' : 'Filme agendado', SCHEDULE, 'POST', {
            action: 'part',
            campaignId: e.id,
            sessionId: f.sessionId,
            ...(series
              ? {
                  season: Number(f.season),
                  episodeFrom: Number(f.from),
                  episodeTo: Number(f.to) || Number(f.from),
                }
              : { film: Number(f.film) }),
            minutes: Number(f.minutes),
            note: f.note.trim() || null,
            atStart: f.atStart,
          }).then((ok) => {
            if (ok) setPart(null);
          });
        }}
      >
        <p className="full text-sm">
          Na live de {session ? fmtDateTime(session.startsAt) : '…'}: <strong>{preview}</strong>
        </p>
        {series ? (
          <>
            <label className="wf-field" htmlFor={`${id}-season-${e.id}`}>
              <span>Temporada</span>
              <input
                id={`${id}-season-${e.id}`}
                type="number"
                min={1}
                max={99}
                className="wf-input"
                value={f.season}
                onChange={(ev) => set({ season: ev.target.value })}
                required
              />
            </label>
            <label className="wf-field" htmlFor={`${id}-from-${e.id}`}>
              <span>Do episódio</span>
              <input
                id={`${id}-from-${e.id}`}
                type="number"
                min={1}
                max={999}
                className="wf-input"
                value={f.from}
                onChange={(ev) => set({ from: ev.target.value })}
                required
              />
            </label>
            <label className="wf-field" htmlFor={`${id}-to-${e.id}`}>
              <span>Até o episódio</span>
              <input
                id={`${id}-to-${e.id}`}
                type="number"
                min={Number(f.from) || 1}
                max={999}
                className="wf-input"
                value={f.to}
                onChange={(ev) => set({ to: ev.target.value })}
                required
              />
            </label>
            {e.plan?.seasonCount && Number(f.season) > e.plan.seasonCount ? (
              <p className="wf-hint full m-0">
                A meta cobre{' '}
                {e.plan.seasonCount === 1 ? '1 temporada' : `${e.plan.seasonCount} temporadas`}.
                Esta vai além dela, e pode ser agendada normalmente.
              </p>
            ) : null}
          </>
        ) : (
          <label className="wf-field" htmlFor={`${id}-film-${e.id}`}>
            <span>Filme</span>
            <select
              id={`${id}-film-${e.id}`}
              className="wf-input"
              value={f.film}
              onChange={(ev) => set({ film: ev.target.value })}
            >
              {films.map((x) => (
                <option key={x.position} value={x.position}>
                  {x.position}. {x.title}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="wf-field" htmlFor={`${id}-min-${e.id}`}>
          <span>Duração (minutos)</span>
          <input
            id={`${id}-min-${e.id}`}
            type="number"
            min={1}
            max={1440}
            className="wf-input"
            value={f.minutes}
            onChange={(ev) => set({ minutes: ev.target.value, minutesTouched: true })}
            required
          />
        </label>
        <label className="wf-field full" htmlFor={`${id}-pnote-${e.id}`}>
          <span>Aviso público (opcional)</span>
          <input
            id={`${id}-pnote-${e.id}`}
            className="wf-input"
            maxLength={140}
            value={f.note}
            onChange={(ev) => set({ note: ev.target.value })}
          />
        </label>
        <label className="wf-switch full">
          <input
            type="checkbox"
            checked={f.atStart}
            onChange={(ev) => set({ atStart: ev.target.checked })}
          />
          No começo da live
        </label>
        <span className="wf-ops-actions full">
          <button type="submit" className="wf-btn wf-btn--sm wf-btn--neon" disabled={busy}>
            Agendar
          </button>
          <button type="button" className="wf-linkbtn text-xs" onClick={() => setPart(null)}>
            Cancelar
          </button>
        </span>
      </form>
    );
  }

  function eventForm(s: AgendaSession, f: EventForm) {
    const set = (patch: Partial<EventForm>) =>
      setEvent({ sessionId: s.id, form: { ...f, ...patch } });
    return (
      <form
        className="wf-ops-form wf-ops-subform"
        aria-label={`Novo evento na live de ${fmtDateTime(s.startsAt)}`}
        onSubmit={(ev) => {
          ev.preventDefault();
          void run('Evento adicionado', SCHEDULE, 'POST', {
            action: 'event',
            sessionId: s.id,
            title: f.title,
            minutes: Number(f.minutes),
            note: f.note.trim() || null,
            atStart: f.atStart,
            posterId: f.posterId,
          }).then((ok) => {
            if (ok) setEvent(null);
          });
        }}
      >
        <label className="wf-field full" htmlFor={`${id}-et-${s.id}`}>
          <span>Nome do evento</span>
          <input
            id={`${id}-et-${s.id}`}
            className="wf-input"
            minLength={2}
            maxLength={60}
            placeholder="Jogando com os Viewers"
            value={f.title}
            onChange={(ev) => set({ title: ev.target.value })}
            required
          />
        </label>
        <label className="wf-field" htmlFor={`${id}-em-${s.id}`}>
          <span>Duração (minutos)</span>
          <input
            id={`${id}-em-${s.id}`}
            type="number"
            min={1}
            max={1440}
            className="wf-input"
            value={f.minutes}
            onChange={(ev) => set({ minutes: ev.target.value })}
            required
          />
        </label>
        <label className="wf-field full" htmlFor={`${id}-en-${s.id}`}>
          <span>Aviso público (opcional)</span>
          <input
            id={`${id}-en-${s.id}`}
            className="wf-input"
            maxLength={140}
            value={f.note}
            onChange={(ev) => set({ note: ev.target.value })}
          />
        </label>
        <label className="wf-switch full">
          <input
            type="checkbox"
            checked={f.atStart}
            onChange={(ev) => set({ atStart: ev.target.checked })}
          />
          No começo da live
        </label>
        <div className="full">
          <MediaDrop
            role="POSTER"
            label="Pôster do evento 2:3 (opcional)"
            hint="mínimo 600×900"
            className="wf-drop--poster wf-drop--event"
            picture={f.poster}
            onUploaded={(posterId, poster) => set({ posterId, poster })}
            onClear={() => set({ posterId: null, poster: null })}
          />
        </div>
        <span className="wf-ops-actions full">
          <button type="submit" className="wf-btn wf-btn--sm wf-btn--neon" disabled={busy}>
            Adicionar evento
          </button>
          <button type="button" className="wf-linkbtn text-xs" onClick={() => setEvent(null)}>
            Cancelar
          </button>
        </span>
      </form>
    );
  }

  /** A segment on a session: a part of a series/franchise, or a custom event. */
  function segmentRow(e: AgendaEntry, s: AgendaSession, i: number) {
    const g = e.segment!;
    const playing = e.status === 'PLAYING';
    const done = e.status === 'DONE';
    const isPart = g.kind === 'PART';
    const series = isEpisodic(e.item?.kind);
    const anime = e.item?.kind === 'ANIME';
    return (
      <li
        key={`${e.kind}:${e.id}`}
        className={rowClass(e, playing ? 'wf-ops-row is-now' : 'wf-ops-row')}
        {...dragProps(e, s)}
      >
        {orderButtons(e, s, i)}
        {!isPart && g.poster ? (
          <span className="wf-ops-thumb">
            <MediaPicture picture={g.poster} alt="" sizes="48px" />
          </span>
        ) : null}
        <div className="wf-ops-row__main">
          <span className="wf-ops-row__title">
            {isPart ? `${e.item?.title ?? ''} · ${g.label}` : g.label}
          </span>
          <span className="wf-muted text-xs">
            {isPart ? (series ? 'Episódios' : 'Filme da franquia') : 'Evento'} ·{' '}
            {formatRuntime(e.runtimeMinutes)}
            {g.note ? ` · “${g.note}”` : ''}
          </span>
        </div>
        <div className="wf-ops-actions">
          {g.atStart ? <span className="wf-pill">No começo</span> : null}
          {done ? (
            <span className="wf-pill wf-pill--ok">{isPart ? 'Assistido' : 'Feito'}</span>
          ) : null}
          {playing ? <span className="wf-pill wf-pill--ok">No ar</span> : null}
          {done ? null : (
            <>
              {s.status === 'LIVE' && !playing ? (
                <button
                  type="button"
                  className="wf-btn wf-btn--sm wf-btn--ghost"
                  disabled={busy}
                  onClick={() =>
                    void run('Agora na live', SCHEDULE, 'POST', {
                      action: 'now',
                      target: target(e),
                    })
                  }
                >
                  {isPart ? 'Agora assistindo' : 'Começar agora'}
                </button>
              ) : null}
              {s.status === 'LIVE' ? (
                <button
                  type="button"
                  className="wf-btn wf-btn--sm wf-btn--neon"
                  disabled={busy}
                  onClick={() =>
                    void run('Concluído', SCHEDULE, 'POST', {
                      action: 'complete',
                      target: target(e),
                    })
                  }
                >
                  Concluído
                </button>
              ) : null}
              {s.status === 'LIVE' && isPart ? (
                <button
                  type="button"
                  className="wf-btn wf-btn--sm wf-btn--ghost"
                  disabled={busy}
                  onClick={() => {
                    if (
                      window.confirm(
                        `Era a última parte de “${e.item?.title ?? ''}”? ${
                          series
                            ? anime
                              ? 'O anime fica como assistido'
                              : 'A série fica como assistida'
                            : 'A franquia fica como assistida'
                        }, sai da fila e as avaliações abrem.`,
                      )
                    ) {
                      void run(
                        series
                          ? anime
                            ? 'Anime concluído'
                            : 'Série concluída'
                          : 'Franquia concluída',
                        SCHEDULE,
                        'POST',
                        {
                          action: 'complete',
                          target: target(e),
                          finish: true,
                        },
                      );
                    }
                  }}
                >
                  {series
                    ? anime
                      ? 'Concluído · fim do anime'
                      : 'Concluído · fim da série'
                    : 'Concluído · fim da franquia'}
                </button>
              ) : null}
              {movePicker(e, s)}
              {e.status === 'SCHEDULED' ? (
                <button
                  type="button"
                  className="wf-linkbtn text-xs"
                  disabled={busy}
                  onClick={() =>
                    void run('Tirado da sessão', SCHEDULE, 'POST', {
                      action: 'remove',
                      target: target(e),
                    })
                  }
                >
                  Tirar da sessão
                </button>
              ) : null}
            </>
          )}
          {!isPart ? (
            <button
              type="button"
              className="wf-linkbtn text-xs"
              disabled={busy}
              onClick={() => setPosterFor(posterFor === e.id ? null : e.id)}
            >
              {g.poster ? 'Trocar pôster' : 'Pôster'}
            </button>
          ) : null}
        </div>
        {!isPart && posterFor === e.id ? (
          <div className="wf-ops-subform">
            <MediaDrop
              role="POSTER"
              label={`Pôster de “${g.label}” 2:3`}
              hint="mínimo 600×900"
              className="wf-drop--poster wf-drop--event"
              picture={g.poster}
              onUploaded={(posterId) => {
                void run('Pôster salvo', SCHEDULE, 'POST', {
                  action: 'event-poster',
                  target: { kind: 'SEGMENT', id: e.id, expectedVersion: e.version },
                  posterId,
                }).then((ok) => ok && setPosterFor(null));
              }}
              onClear={() => {
                void run('Pôster removido', SCHEDULE, 'POST', {
                  action: 'event-poster',
                  target: { kind: 'SEGMENT', id: e.id, expectedVersion: e.version },
                  posterId: null,
                }).then((ok) => ok && setPosterFor(null));
              }}
            />
          </div>
        ) : null}
      </li>
    );
  }

  function entryRow(e: AgendaEntry, s: AgendaSession | null, i = 0) {
    if (e.segment && s) return segmentRow(e, s, i);
    if (!s && inParts(e)) return campaignQueueRow(e);
    const isNow = !!s && !!e.item && s.nowItemId === e.item.id && !s.playing?.segment;
    const done = e.status === 'COMPLETED' || e.status === 'WATCHED';
    return (
      <li
        key={`${e.kind}:${e.id}`}
        className={rowClass(e, isNow ? 'wf-ops-row is-now' : 'wf-ops-row')}
        {...(s ? dragProps(e, s) : {})}
      >
        {s ? orderButtons(e, s, i) : null}
        <div className="wf-ops-row__main">
          <span className="wf-ops-row__title">{titleOf(e)}</span>
          <span className="wf-muted text-xs">
            {inParts(e) ? 'Campanha inteira' : formatRuntime(e.runtimeMinutes)}
            {e.sponsor
              ? ` · ${e.sponsor}`
              : e.kind === 'ORDER'
                ? ' · Anônimo'
                : e.kind === 'CAMPAIGN' && !inParts(e)
                  ? ' · vaquinha · meta atingida'
                  : ''}
            {e.publicCode ? ` · ${e.publicCode}` : ''}
          </span>
          {e.message ? <span className="text-xs">“{e.message}”</span> : null}
        </div>
        <div className={s ? 'wf-ops-actions' : 'wf-ops-actions wf-ops-actions--queue'}>
          {e.tier ? <span className="wf-pill wf-pill--warn">{TIER_PT[e.tier]}</span> : null}
          {done ? <span className="wf-pill wf-pill--ok">Assistido</span> : null}
          {isNow ? <span className="wf-pill wf-pill--ok">No ar</span> : null}
          {!s ? (
            <>
              {sessionPicker(e)}
              <button
                type="button"
                className="wf-btn wf-btn--sm wf-btn--neon"
                disabled={busy || !pick[e.id]}
                onClick={() =>
                  void run('Agendado', SCHEDULE, 'POST', {
                    action: 'add',
                    target: target(e),
                    sessionId: pick[e.id],
                  })
                }
              >
                Agendar
              </button>
            </>
          ) : done ? null : (
            <>
              {s.status === 'LIVE' && !isNow ? (
                <button
                  type="button"
                  className="wf-btn wf-btn--sm wf-btn--ghost"
                  disabled={busy}
                  onClick={() =>
                    void run('Agora assistindo', SCHEDULE, 'POST', {
                      action: 'now',
                      target: target(e),
                    })
                  }
                >
                  Agora assistindo
                </button>
              ) : null}
              {s.status === 'LIVE' ? (
                <button
                  type="button"
                  className="wf-btn wf-btn--sm wf-btn--neon"
                  disabled={busy}
                  onClick={() => {
                    if (
                      window.confirm(`Marcar “${titleOf(e)}” como assistido? As avaliações abrem.`)
                    ) {
                      void run('Concluído', SCHEDULE, 'POST', {
                        action: 'complete',
                        target: target(e),
                      });
                    }
                  }}
                >
                  Concluído
                </button>
              ) : null}
              {movePicker(e, s)}
              {e.status === 'SCHEDULED' && !isNow ? (
                <button
                  type="button"
                  className="wf-linkbtn text-xs"
                  disabled={busy}
                  onClick={() =>
                    void run('Voltou para a fila', SCHEDULE, 'POST', {
                      action: 'remove',
                      target: target(e),
                    })
                  }
                >
                  Tirar da sessão
                </button>
              ) : null}
            </>
          )}
        </div>
      </li>
    );
  }

  const toastLine = toast ? (
    <p role="status" className={toast.ok ? 'wf-toast wf-toast--ok' : 'wf-toast wf-toast--err'}>
      {toast.text}
    </p>
  ) : null;

  return (
    <>
      {/* live mode: below the live card, so its buttons never move under the pointer */}
      {liveOnly ? null : toastLine}

      {liveOnly ? null : (
        <form
          className="wf-ops-card"
          onSubmit={(ev) => {
            ev.preventDefault();
            void run('Sessão criada', '/api/v1/admin/sessions', 'POST', {
              startsAt: fromLocalInput(form.startsAt),
              capacityMinutes: Number(form.capacity),
              publicNote: form.note || null,
            });
          }}
        >
          <h2>Nova sessão</h2>
          <div className="wf-ops-form">
            <label className="wf-field" htmlFor={`${id}-start`}>
              <span>Começa em (horário de Brasília)</span>
              <input
                id={`${id}-start`}
                type="datetime-local"
                className="wf-input"
                value={form.startsAt}
                onChange={(e) => setForm({ ...form, startsAt: e.target.value })}
                required
              />
            </label>
            <label className="wf-field" htmlFor={`${id}-cap`}>
              <span>Capacidade (minutos)</span>
              <input
                id={`${id}-cap`}
                type="number"
                min={15}
                max={1440}
                className="wf-input"
                value={form.capacity}
                onChange={(e) => setForm({ ...form, capacity: e.target.value })}
                required
              />
            </label>
            <label className="wf-field" htmlFor={`${id}-note`}>
              <span>Aviso público (opcional)</span>
              <input
                id={`${id}-note`}
                className="wf-input"
                maxLength={140}
                value={form.note}
                onChange={(e) => setForm({ ...form, note: e.target.value })}
              />
            </label>
            <button type="submit" className="wf-btn wf-btn--neon" disabled={busy}>
              Criar sessão
            </button>
          </div>
        </form>
      )}

      <div className={liveOnly ? 'grid gap-4' : 'wf-ops-grid'}>
        {liveOnly ? null : (
          <section className="wf-ops-card" aria-labelledby={`${id}-q`}>
            <h2 id={`${id}-q`}>Fila ({data.queue.length})</h2>
            <p className="wf-muted text-xs">
              Filmes pagos e campanhas com meta atingida, na ordem: Topo da fila, Prioridade e
              depois por data de pagamento. Séries entram aos poucos (alguns episódios por live) e
              franquias um filme por vez: elas ficam aqui até você marcar o fim.
            </p>
            {data.queue.length ? (
              <div className="wf-ops-sort">
                <label className="wf-field wf-ops-search" htmlFor={`${id}-find`}>
                  <span className="sr-only">Buscar na fila</span>
                  <input
                    id={`${id}-find`}
                    type="search"
                    className="wf-input"
                    placeholder="Buscar por título, nome ou código…"
                    autoComplete="off"
                    spellCheck={false}
                    maxLength={60}
                    value={find}
                    onChange={(e) => setFind(e.target.value)}
                  />
                </label>
                <label className="wf-field wf-field--inline" htmlFor={`${id}-sort`}>
                  <span>Ordenar</span>
                  <select
                    id={`${id}-sort`}
                    className="wf-input"
                    value={sort}
                    onChange={(e) => setSort(e.target.value as QueueSort)}
                  >
                    <option value="fila">Ordem da fila</option>
                    <option value="az">Título A → Z</option>
                    <option value="za">Título Z → A</option>
                  </select>
                </label>
              </div>
            ) : null}
            {data.queue.length ? (
              found.length ? (
                <ul className="wf-ops-list">{found.map((e) => entryRow(e, null))}</ul>
              ) : (
                <p className="wf-muted text-sm" role="status">
                  Nada na fila com “{find.trim()}”.
                </p>
              )
            ) : (
              <p className="wf-muted">Nada na fila.</p>
            )}
          </section>
        )}

        <div className="grid gap-4">
          {liveOnly ? null : daysOffCard()}
          {shown.length ? null : (
            <p className="wf-muted">
              {liveOnly ? 'Nenhuma live no ar nem marcada.' : 'Nenhuma sessão ainda.'}
            </p>
          )}
          {!liveOnly && upcoming.length > 1 ? (
            <p className="wf-muted text-xs">
              Arraste um item para outra live para mudar o dia dele, ou use “Mover para…” no item.
            </p>
          ) : null}
          {!liveOnly && past.length ? (
            <div className="wf-ops-actions">
              <button
                type="button"
                className="wf-btn wf-btn--sm wf-btn--ghost"
                disabled={busy}
                onClick={() => {
                  const what =
                    past.length === 1
                      ? 'a sessão encerrada ou cancelada'
                      : `as ${past.length} sessões encerradas ou canceladas`;
                  if (
                    window.confirm(
                      `Tirar da agenda ${what}? O que foi assistido nelas continua registrado.`,
                    )
                  ) {
                    void run('Agenda limpa', '/api/v1/admin/sessions/clear', 'POST', undefined);
                  }
                }}
              >
                Limpar encerradas e canceladas
              </button>
            </div>
          ) : null}
          {shown.map((s) => (
            <section
              key={s.id}
              className={[
                'wf-ops-card',
                s.status === 'LIVE' ? 'is-live' : '',
                s.stale ? 'is-stale' : '',
                dropOn?.id === s.id ? (dropOn.fits ? 'is-drop' : 'is-drop-full') : '',
              ]
                .filter(Boolean)
                .join(' ')}
              aria-label={`Sessão de ${fmtDateTime(s.startsAt)}`}
              {...dropProps(s)}
            >
              <div className="wf-ops-row__main">
                <h3>
                  {fmtDateTime(s.startsAt)} · {STATUS_PT[s.status]}
                </h3>
                {s.stale ? (
                  <p className="wf-ops-stale" role="note">
                    Esta live não foi iniciada nem cancelada. Se ela não aconteceu, toque em
                    “Cancelar sessão”: o que estava nela volta para a fila.
                  </p>
                ) : null}
                {s.status === 'PLANNED' && offOn(s.startsAt) ? (
                  <span className="wf-pill wf-pill--warn">
                    Marcado como {DAY_OFF_LABEL[offOn(s.startsAt)!.reason].toLowerCase()} neste dia
                  </span>
                ) : null}
                <span className="wf-muted text-xs">
                  {s.bookedMinutes} de {s.capacityMinutes} min agendados
                  {s.publicNote ? ` · “${s.publicNote}”` : ''}
                  {s.playing?.segment
                    ? ` · no ar: ${s.playing.item ? `${s.playing.item.title} · ` : ''}${s.playing.segment.label}`
                    : s.nowItem
                      ? ` · no ar: ${s.nowItem.title}`
                      : ''}
                </span>
              </div>
              <progress
                className="wf-progress wf-progress--sm"
                max={s.capacityMinutes}
                value={Math.min(s.bookedMinutes, s.capacityMinutes)}
                aria-label={`${s.bookedMinutes} de ${s.capacityMinutes} minutos`}
              />
              {s.entries.length ? (
                <ul className="wf-ops-list">{s.entries.map((e, i) => entryRow(e, s, i))}</ul>
              ) : (
                <p className="wf-muted text-sm">Nada agendado.</p>
              )}
              {event?.sessionId === s.id ? eventForm(s, event.form) : null}
              {postpone?.sessionId === s.id ? postponeForm(s, postpone) : null}
              <div className="wf-ops-actions">
                {s.status === 'PLANNED' ? (
                  <button
                    type="button"
                    className="wf-btn wf-btn--sm wf-btn--neon"
                    disabled={busy}
                    onClick={() =>
                      void run('Sessão ao vivo', `/api/v1/admin/sessions/${s.id}/start`, 'POST', {
                        expectedVersion: s.version,
                      })
                    }
                  >
                    Começar live
                  </button>
                ) : null}
                {s.status === 'LIVE' ? (
                  <button
                    type="button"
                    className="wf-btn wf-btn--sm wf-btn--ghost"
                    disabled={busy}
                    onClick={() => {
                      if (
                        window.confirm(
                          'Encerrar a live? O que não foi assistido volta para a fila.',
                        )
                      ) {
                        void run('Sessão encerrada', `/api/v1/admin/sessions/${s.id}/end`, 'POST', {
                          expectedVersion: s.version,
                        });
                      }
                    }}
                  >
                    Encerrar live
                  </button>
                ) : null}
                {(s.status === 'PLANNED' || s.status === 'LIVE') && event?.sessionId !== s.id ? (
                  <button
                    type="button"
                    className="wf-btn wf-btn--sm wf-btn--ghost"
                    disabled={busy}
                    onClick={() =>
                      setEvent({
                        sessionId: s.id,
                        form: {
                          title: '',
                          minutes: '60',
                          atStart: false,
                          note: '',
                          posterId: null,
                          poster: null,
                        },
                      })
                    }
                  >
                    Adicionar evento
                  </button>
                ) : null}
                {!liveOnly && s.status === 'PLANNED' && !s.stale && data.queue.length ? (
                  <button
                    type="button"
                    className="wf-btn wf-btn--sm wf-btn--ghost"
                    disabled={busy}
                    onClick={() => void fillFromQueue(s)}
                  >
                    Encher com a Fila
                  </button>
                ) : null}
                {s.status === 'PLANNED' || s.status === 'LIVE' ? (
                  <button
                    type="button"
                    className="wf-linkbtn text-xs"
                    disabled={busy}
                    onClick={() => {
                      const v = window.prompt(
                        'Nova capacidade em minutos',
                        String(s.capacityMinutes),
                      );
                      if (v) {
                        void run('Capacidade alterada', `/api/v1/admin/sessions/${s.id}`, 'PATCH', {
                          expectedVersion: s.version,
                          capacityMinutes: Number(v),
                        });
                      }
                    }}
                  >
                    Mudar capacidade
                  </button>
                ) : null}
                {s.status === 'PLANNED' && postpone?.sessionId !== s.id ? (
                  <button
                    type="button"
                    className="wf-btn wf-btn--sm wf-btn--ghost"
                    disabled={busy}
                    onClick={() => setPostpone({ sessionId: s.id, days: 1, cascade: true })}
                  >
                    Adiar
                  </button>
                ) : null}
                {s.status === 'PLANNED' ? (
                  <button
                    type="button"
                    className="wf-linkbtn text-xs"
                    disabled={busy}
                    onClick={() => {
                      if (window.confirm('Cancelar esta sessão? Tudo volta para a fila.')) {
                        void run(
                          'Sessão cancelada',
                          `/api/v1/admin/sessions/${s.id}/cancel`,
                          'POST',
                          { expectedVersion: s.version },
                        );
                      }
                    }}
                  >
                    Cancelar sessão
                  </button>
                ) : null}
              </div>
            </section>
          ))}
        </div>
      </div>
      {liveOnly ? toastLine : null}
    </>
  );
}
