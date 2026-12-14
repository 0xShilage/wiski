'use client';
import Link from 'next/link';
import { useState } from 'react';
import { Img } from '@/components/Img';
import { apiFetch } from '@/lib/api-fetch';
import type { OscarCategory, OscarNominee } from '@/lib/oscars';

/** Who is looking: signed out, not onboarded yet, suspended, or able to guess. */
export type OscarViewer = 'guest' | 'onboarding' | 'suspended' | 'ready';
type Guesses = Record<string, string>;

/**
 * The board of /oscar with the guesses (2026-12-13). Each card is a category; once its nominees
 * are out, a signed-in viewer taps the one they think will win (tap it again to take the guess
 * back). Guesses close when the ceremony starts, and a category closes as soon as its winner is
 * marked; then each card says whether the guess was right.
 */
export function OscarBoard({
  categories,
  nominationsDay,
  viewer,
  open,
  initialGuesses,
  signInHref,
}: {
  categories: OscarCategory[];
  nominationsDay: string;
  viewer: OscarViewer;
  /** before the ceremony's start */
  open: boolean;
  initialGuesses: Guesses;
  signInHref: string | null;
}) {
  const [guesses, setGuesses] = useState<Guesses>(initialGuesses);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const withNominees = categories.filter((c) => c.nominees.length);
  const canGuess = viewer === 'ready' && open;
  const guessed = withNominees.filter((c) =>
    c.nominees.some((n) => n.id === guesses[c.key]),
  ).length;

  async function pick(c: OscarCategory, n: OscarNominee) {
    const nomineeId = guesses[c.key] === n.id ? null : n.id;
    setBusy(c.key);
    setError(null);
    const r = await apiFetch<{ guesses: Guesses }>('/api/v1/oscar/guesses', {
      method: 'PUT',
      body: { category: c.key, nomineeId },
    });
    setBusy(null);
    if (r.ok) setGuesses(r.data.guesses);
    else setError(r.problem.detail);
  }

  return (
    <>
      <div className="wf-oscars__guess-bar">
        {!withNominees.length ? (
          <p>Os palpites abrem quando os indicados saírem, em {nominationsDay}.</p>
        ) : !open ? (
          <p>
            Os palpites fecharam quando a cerimônia começou.
            {viewer === 'ready' ? ` Você palpitou em ${guessed} de ${withNominees.length}.` : ''}
          </p>
        ) : viewer === 'guest' ? (
          <>
            <p>Entre com sua conta Google para dar seus palpites e disputar o ranking.</p>
            {signInHref ? (
              <a href={signInHref} className="wf-oscars__guess-cta" rel="nofollow">
                Entrar para palpitar
              </a>
            ) : null}
          </>
        ) : viewer === 'onboarding' ? (
          <>
            <p>Escolha seu nome de usuário antes de palpitar.</p>
            <Link href="/bem-vindo" className="wf-oscars__guess-cta">
              Escolher nome de usuário
            </Link>
          </>
        ) : viewer === 'suspended' ? (
          <p>Sua conta está suspensa e não pode palpitar agora.</p>
        ) : (
          <p>
            <strong>
              Seus palpites: {guessed} de {withNominees.length}.
            </strong>{' '}
            Toque em quem você acha que vai ganhar. Dá para mudar até a cerimônia começar.
          </p>
        )}
        {error ? (
          <p role="alert" className="wf-oscars__guess-error">
            {error}
          </p>
        ) : null}
      </div>
      <ul className="wf-oscars__grid">
        {categories.map((c) => (
          <Card
            key={c.key}
            c={c}
            nominationsDay={nominationsDay}
            picked={guesses[c.key] ?? null}
            canGuess={canGuess && !c.nominees.some((n) => n.winner)}
            busy={busy === c.key}
            onPick={(n) => void pick(c, n)}
          />
        ))}
      </ul>
    </>
  );
}

function Card({
  c,
  nominationsDay,
  picked,
  canGuess,
  busy,
  onPick,
}: {
  c: OscarCategory;
  nominationsDay: string;
  picked: string | null;
  canGuess: boolean;
  busy: boolean;
  onPick: (n: OscarNominee) => void;
}) {
  const id = `oscar-${c.key}`;
  const winner = c.nominees.find((n) => n.winner) ?? null;
  const pickedHere = c.nominees.some((n) => n.id === picked);
  const verdict = winner && pickedHere ? (winner.id === picked ? 'right' : 'wrong') : null;
  return (
    <li className="wf-oscars__card" aria-labelledby={id} aria-busy={busy || undefined}>
      <Img
        src="/oscars/estatueta-dourada.webp"
        alt=""
        width={205}
        height={480}
        sizes="96px"
        className="wf-oscars__statue"
      />
      <h3 id={id} className="wf-oscars__cat">
        {c.name}
      </h3>
      {c.note ? <p className="wf-oscars__note">{c.note}</p> : null}
      {verdict ? (
        <p className={`wf-oscars__verdict is-${verdict}`}>
          {verdict === 'right' ? 'Você acertou' : 'Não foi dessa vez'}
        </p>
      ) : null}
      {c.nominees.length ? (
        <ul className="wf-oscars__nominees">
          {c.nominees.map((n) => {
            const mine = n.id === picked;
            const cls = [n.winner ? 'is-winner' : '', mine ? 'is-picked' : '']
              .filter(Boolean)
              .join(' ');
            const body = (
              <>
                <span className="wf-oscars__nominee">{n.name}</span>
                {n.work ? <span className="wf-oscars__work">{n.work}</span> : null}
                {n.winner ? <span className="wf-oscars__won">Vencedor</span> : null}
                {mine ? <span className="wf-oscars__mine">Seu palpite</span> : null}
              </>
            );
            return (
              <li key={n.id} className={cls || undefined}>
                {canGuess ? (
                  <button
                    type="button"
                    className="wf-oscars__pick"
                    aria-pressed={mine}
                    disabled={busy}
                    onClick={() => onPick(n)}
                  >
                    {body}
                  </button>
                ) : (
                  body
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="wf-oscars__empty">Indicados em {nominationsDay}</p>
      )}
    </li>
  );
}
