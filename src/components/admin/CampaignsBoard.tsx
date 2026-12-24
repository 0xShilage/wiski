'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useId, useState, type FormEvent } from 'react';
import { MediaPicture } from '@/components/media/MediaPicture';
import { goalRange, missingCents, type CampaignRow } from '@/lib/admin/campaigns';
import { formatBRL } from '@/lib/catalog/pricing';
import { adminFetch } from '@/lib/passkey-client';
import { KIND_UI } from './types';

type State = CampaignRow['state'];
const FILTERS: { id: State; label: string; empty: string }[] = [
  { id: 'OPEN', label: 'Abertas', empty: 'Nenhuma vaquinha aberta agora.' },
  { id: 'PAUSED', label: 'Pausadas', empty: 'Nenhuma vaquinha pausada.' },
  {
    id: 'FUNDED',
    label: 'Completas',
    empty: 'Nenhuma vaquinha completa esperando a live.',
  },
];

const dateFmt = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  weekday: 'short',
  day: 'numeric',
  month: 'numeric',
});

type Editing = { itemId: string; what: 'extend' | 'goal' };

/**
 * Financeiro › Vaquinhas (2026-12-24): how much each campaign raised and how much is missing, with
 * the two things done here — a longer deadline and a lower goal — without opening the title. Same
 * endpoints (and Google/second-factor confirmation) as the title's editor.
 */
export function CampaignsBoard({ campaigns }: { campaigns: CampaignRow[] }) {
  const router = useRouter();
  const count = (s: State) => campaigns.filter((c) => c.state === s).length;
  const [filter, setFilter] = useState<State>(
    !count('OPEN') && count('PAUSED') ? 'PAUSED' : 'OPEN',
  );
  const [editing, setEditing] = useState<Editing | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);

  const shown = campaigns.filter((c) => c.state === filter);
  const waiting = campaigns.filter((c) => c.state !== 'FUNDED');
  const missing = waiting.reduce((s, c) => s + missingCents(c), 0);
  const soon = campaigns.filter((c) => c.state === 'OPEN' && c.soon).length;
  const paused = count('PAUSED');

  async function save(c: CampaignRow, what: Editing['what'], body: unknown, done: string) {
    setBusy(true);
    setToast(null);
    const r = await adminFetch(`/api/v1/admin/campaigns/${c.itemId}/${what}`, {
      method: 'POST',
      body,
    });
    setBusy(false);
    if (r.ok) {
      setEditing(null);
      setToast({ ok: true, text: done });
      router.refresh();
    } else {
      setToast({ ok: false, text: r.problem.detail });
    }
  }

  return (
    <>
      <div className="wf-camps__top">
        <p className="wf-camps__sum">
          {waiting.length ? (
            <>
              Faltam <b>{formatBRL(missing)}</b> em{' '}
              {waiting.length === 1 ? '1 vaquinha' : `${waiting.length} vaquinhas`}.{' '}
              {soon ? (
                <em>{soon === 1 ? '1 acaba em até 3 dias.' : `${soon} acabam em até 3 dias.`}</em>
              ) : null}{' '}
              {paused ? (
                <em>{paused === 1 ? '1 está pausada.' : `${paused} estão pausadas.`}</em>
              ) : null}
            </>
          ) : (
            'Nenhuma vaquinha esperando dinheiro.'
          )}
        </p>
        <div className="wf-achips" role="group" aria-label="Situação">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={filter === f.id}
              onClick={() => {
                setFilter(f.id);
                setEditing(null);
              }}
            >
              {f.label} <small>{count(f.id)}</small>
            </button>
          ))}
        </div>
      </div>
      {toast ? (
        <p role="status" className={toast.ok ? 'wf-toast wf-toast--ok' : 'wf-toast wf-toast--err'}>
          {toast.text}
        </p>
      ) : null}
      {shown.length ? (
        <ul className="wf-camps">
          {shown.map((c) => (
            <li key={c.itemId} className={c.soon ? 'wf-camp is-soon' : 'wf-camp'}>
              <span className="wf-camp__poster" aria-hidden="true">
                <MediaPicture picture={c.poster} alt="" sizes="40px" />
              </span>
              <div className="wf-camp__title">
                <Link
                  href={`/admin/catalogo?${new URLSearchParams({ tipo: KIND_UI[c.kind].tipo, item: c.itemId })}`}
                  prefetch={false}
                >
                  {c.title}
                </Link>
                <span>{KIND_UI[c.kind].one}</span>
              </div>
              <div className="wf-camp__money">
                <span>
                  <b>{formatBRL(c.raisedCents)}</b> de {formatBRL(c.goalCents)}
                </span>
                <progress
                  className="wf-progress"
                  max={c.goalCents}
                  value={Math.min(c.raisedCents, c.goalCents)}
                  aria-label={`Arrecadado para ${c.title}`}
                />
                <span className="wf-camp__small">
                  {c.supporters === 1 ? '1 apoio' : `${c.supporters} apoios`}
                  {c.reservedCents ? `, ${formatBRL(c.reservedCents)} em Pix aberto` : ''}
                </span>
              </div>
              <div className="wf-camp__when">
                {c.state === 'FUNDED' ? (
                  <b>Meta batida</b>
                ) : (
                  <>
                    <b>
                      {missingCents(c) ? `Faltam ${formatBRL(missingCents(c))}` : 'Valor completo'}
                    </b>
                    <span>
                      {c.state === 'PAUSED' ? 'Pausou em ' : 'Até '}
                      {dateFmt.format(new Date(c.deadlineAt)).replace('.', '')}
                    </span>
                  </>
                )}
              </div>
              {c.state === 'FUNDED' ? (
                <div className="wf-camp__do">
                  <Link
                    href="/admin/agenda"
                    prefetch={false}
                    className="wf-btn wf-btn--ghost wf-btn--sm"
                  >
                    Marcar na agenda
                  </Link>
                </div>
              ) : (
                <div className="wf-camp__do">
                  <button
                    type="button"
                    className={
                      c.soon ? 'wf-btn wf-btn--neon wf-btn--sm' : 'wf-btn wf-btn--ghost wf-btn--sm'
                    }
                    aria-expanded={editing?.itemId === c.itemId && editing.what === 'extend'}
                    onClick={() => setEditing({ itemId: c.itemId, what: 'extend' })}
                  >
                    Prorrogar<span className="sr-only">: {c.title}</span>
                  </button>
                  {goalRange(c) ? (
                    <button
                      type="button"
                      className="wf-btn wf-btn--ghost wf-btn--sm"
                      aria-expanded={editing?.itemId === c.itemId && editing.what === 'goal'}
                      onClick={() => setEditing({ itemId: c.itemId, what: 'goal' })}
                    >
                      Baixar a meta<span className="sr-only">: {c.title}</span>
                    </button>
                  ) : null}
                </div>
              )}
              {editing?.itemId === c.itemId ? (
                <EditForm
                  key={editing.what}
                  campaign={c}
                  what={editing.what}
                  busy={busy}
                  onCancel={() => setEditing(null)}
                  onSave={(body, done) => void save(c, editing.what, body, done)}
                />
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="wf-today__empty">{FILTERS.find((f) => f.id === filter)!.empty}</p>
      )}
    </>
  );
}

function EditForm({
  campaign: c,
  what,
  busy,
  onCancel,
  onSave,
}: {
  campaign: CampaignRow;
  what: Editing['what'];
  busy: boolean;
  onCancel: () => void;
  onSave: (body: unknown, done: string) => void;
}) {
  const id = useId();
  const range = goalRange(c);
  const [value, setValue] = useState(what === 'extend' ? '7' : '');
  const [error, setError] = useState<string | null>(null);
  const min = what === 'extend' ? 1 : (range?.min ?? 0);
  const max = what === 'extend' ? 365 : (range?.max ?? 0);

  function submit(e: FormEvent) {
    e.preventDefault();
    const n = Number(value);
    if (!/^\d+$/.test(value) || n < min || n > max) {
      setError(
        what === 'extend'
          ? 'Escolha de 1 a 365 dias.'
          : `A nova meta vai de R$ ${min} (o que já entrou) a R$ ${max}.`,
      );
      return;
    }
    if (what === 'extend') {
      onSave(
        { days: n },
        `${c.title}: prazo ${n === 1 ? '1 dia' : `${n} dias`} maior. Já aparece no site.`,
      );
    } else {
      onSave({ goalCents: n * 100 }, `${c.title}: a meta agora é R$ ${n}.`);
    }
  }

  return (
    <form className="wf-camp__edit" onSubmit={submit} noValidate>
      <label htmlFor={`${id}-v`}>
        {what === 'extend' ? 'Quantos dias a mais?' : 'Nova meta, em reais inteiros'}
      </label>
      <input
        id={`${id}-v`}
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        value={value}
        autoFocus
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-e` : undefined}
        onChange={(e) => {
          setValue(e.target.value);
          setError(null);
        }}
      />
      <button type="submit" className="wf-btn wf-btn--neon wf-btn--sm" disabled={busy}>
        {busy ? 'Salvando…' : what === 'extend' ? 'Prorrogar' : 'Baixar a meta'}
      </button>
      <button type="button" className="wf-btn wf-btn--ghost wf-btn--sm" onClick={onCancel}>
        Cancelar
      </button>
      {what === 'goal' && !error ? (
        <p>
          De R$ {min} a R$ {max}. Com R$ {min},{' '}
          {c.reservedCents ? 'a meta fica no mínimo' : 'a vaquinha fecha na hora'}.
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-e`} role="alert">
          {error}
        </p>
      ) : null}
    </form>
  );
}
