'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { SeatRoom } from '@/components/catalog/SeatRoom';
import { IconLock } from '@/components/ui/icons';
import { apiFetch, type Problem } from '@/lib/api-fetch';
import { formatBRL } from '@/lib/catalog/pricing';
import type { PublicCampaign } from '@/lib/catalog/types';
import { firstAmount, quickAmounts } from '@/lib/checkout/amounts';
import type { CheckoutProps } from '@/lib/checkout/types';
import { previewSeats, type SeatMap } from '@/lib/seat-map';
import {
  appearance,
  buyerPayload,
  ContactField,
  emptyBuyer,
  ExtrasFields,
  fieldErrors,
  focusFirstMissing,
  LegalField,
  missingBuyer,
  type BuyerState,
} from './BuyerFields';
import { Turnstile, type TurnstileHandle } from './Turnstile';

type Created = { publicCode: string; accessToken: string };
/** "R$ 10", or "R$ 10,50" when there are centavos */
const brl = (cents: number) => formatBRL(cents).replace(/,00$/, '');

/**
 * "Encha a sala" (2026-12-22): the contribution in two short steps. First the amount, with its
 * seats lighting up in the campaign's little cinema; then the e-mail, the terms and the Pix.
 * Everything optional is folded behind one line that says how the person shows up on the live.
 * Whole-real amounts from R$ 5, never above what's left (11 §2.2; the server enforces it).
 */
export function PayPanel({
  to,
  campaign,
  map,
  enters,
  deadline,
  props,
}: {
  /** a campaign, or a movie (2026-12-18: its first contribution opens its campaign) */
  to: { campaignId: string } | { movieId: string };
  campaign: Pick<PublicCampaign, 'goalCents' | 'raisedCents' | 'remainingCents'>;
  map: SeatMap;
  /** "o filme entra", "a série entra"… */
  enters: string;
  /** dd/mm */
  deadline: string;
  props: CheckoutProps;
}) {
  const id = useId();
  const router = useRouter();
  const min = props.contributionMinCents;
  const [remaining, setRemaining] = useState(campaign.remainingCents);
  const quick = quickAmounts(remaining, min);
  const [picked, setPicked] = useState(() => firstAmount(quick));
  const [other, setOther] = useState<string | null>(null);
  const [step, setStep] = useState<1 | 2>(1);
  const [amountError, setAmountError] = useState(false);
  const [buyer, setBuyer] = useState<BuyerState>(emptyBuyer);
  const [extras, setExtras] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [busy, setBusy] = useState(false);
  const [captchaDown, setCaptchaDown] = useState(false);
  const [missing, setMissing] = useState<Record<string, string>>({});
  const idem = useRef<string>(crypto.randomUUID());
  const turnstile = useRef<TurnstileHandle>(null);
  const form = useRef<HTMLFormElement>(null);
  const moved = useRef(false);

  const cents = other === null ? picked : /^\d{1,5}$/.test(other) ? Number(other) * 100 : NaN;
  const valid = Number.isFinite(cents) && cents >= min && cents <= remaining;
  const most = Math.floor(remaining / 100) * 100;
  const preview = useMemo(
    () =>
      previewSeats(map, valid ? cents : 0, {
        goalCents: campaign.goalCents,
        remainingCents: remaining,
      }),
    [map, valid, cents, campaign.goalCents, remaining],
  );
  const seats = preview.size === 1 ? '1 lugar' : `${preview.size} lugares`;

  // the focus follows the person to the new step (not on the first render)
  useEffect(() => {
    if (!moved.current) return;
    form.current
      ?.querySelector<HTMLElement>(
        step === 2
          ? 'input[name="email"], input[name="legal"]'
          : 'input[name="amount"], [aria-pressed="true"]',
      )
      ?.focus();
  }, [step]);

  const goTo = (next: 1 | 2) => {
    moved.current = true;
    setProblem(null);
    setStep(next);
  };

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    if (!valid) {
      setAmountError(true);
      if (step === 2) goTo(1);
      else form.current?.querySelector<HTMLElement>('input[name="amount"]')?.focus();
      return;
    }
    if (step === 1) {
      goTo(2);
      return;
    }
    const miss = missingBuyer(buyer, props, token);
    setMissing(miss);
    if (Object.keys(miss).length || !token) {
      focusFirstMissing(e.currentTarget, miss);
      return;
    }
    setBusy(true);
    setProblem(null);
    const url =
      'movieId' in to
        ? `/api/v1/movies/${to.movieId}/contributions`
        : `/api/v1/campaigns/${to.campaignId}/contributions`;
    const r = await apiFetch<Created>(url, {
      method: 'POST',
      headers: { 'idempotency-key': idem.current, 'x-turnstile-token': token },
      body: { amountCents: cents, ...buyerPayload(buyer, props) },
    });
    if (r.ok) {
      router.push(`/pedido/${r.data.publicCode}#t=${r.data.accessToken}`);
      return;
    }
    setBusy(false);
    setProblem(r.problem);
    const bad = fieldErrors(r.problem.errors);
    if (bad.displayName || bad.message) setExtras(true);
    turnstile.current?.reset();
    idem.current = crypto.randomUUID();
    if (r.problem.remainingCents) setRemaining(Number(r.problem.remainingCents));
  }

  // a message from "Gerar Pix" goes away as soon as its field is fixed (2026-12-12)
  const shown = Object.fromEntries(
    Object.entries(missingBuyer(buyer, props, token)).filter(([k]) => k in missing),
  );
  const errors = { ...fieldErrors(problem?.errors), ...shown };
  const part = { props, value: buyer, onChange: setBuyer, errors };

  const label =
    `Sala de cinema da campanha: ${map.percent}% da meta, ${map.taken} de ${map.total} lugares ` +
    `ocupados${map.held ? `, ${map.held} reservados` : ''}` +
    `${map.seats.some((s) => s.mine) ? ', um deles é o seu' : ''}.`;

  return (
    <div className="wf-pay" data-step={step}>
      <div className="wf-pay__head">
        <h2>Encha a sala</h2>
        <p>
          <b>{brl(campaign.raisedCents)}</b> de {brl(campaign.goalCents)}
        </p>
      </div>
      <div className="wf-pay__room">
        <SeatRoom map={map} label={label} preview={preview} plain />
      </div>

      {remaining < min ? (
        <p className="wf-pay__line">
          Faltam só {formatBRL(remaining)}, menos que a contribuição mínima. O streamer fecha a
          campanha por aqui.
        </p>
      ) : (
        <form ref={form} className="wf-pay__form" onSubmit={submit} noValidate>
          {step === 1 ? (
            <>
              <p className="wf-pay__line" aria-live="polite">
                {valid ? (
                  <>
                    <b>{brl(cents)}</b>{' '}
                    {cents >= remaining ? `enche a sala, e ${enters} na Fila.` : `acende ${seats}.`}
                  </>
                ) : (
                  'Quanto você quer colocar?'
                )}
              </p>
              <div className="wf-pay__amounts" role="group" aria-label="Valor da contribuição">
                {quick.map((q) => {
                  const on = other === null && picked === q;
                  return (
                    <button
                      key={q}
                      type="button"
                      className={on ? 'wf-pay__amount is-on' : 'wf-pay__amount'}
                      aria-pressed={on}
                      onClick={() => {
                        setPicked(q);
                        setOther(null);
                        setAmountError(false);
                      }}
                    >
                      {brl(q)}
                    </button>
                  );
                })}
                {most > min ? (
                  <button
                    type="button"
                    className={other === null ? 'wf-pay__amount' : 'wf-pay__amount is-on'}
                    aria-pressed={other !== null}
                    onClick={() => setOther((o) => o ?? String(picked / 100))}
                  >
                    Outro
                  </button>
                ) : null}
              </div>
              {other === null ? null : (
                <label className="wf-field" htmlFor={`${id}-amount`}>
                  <span>
                    De {brl(min)} a {brl(most)}, em reais inteiros
                  </span>
                  <input
                    id={`${id}-amount`}
                    className="wf-input"
                    name="amount"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={5}
                    value={other}
                    onChange={(e) => {
                      setOther(e.target.value.replace(/\D/g, ''));
                      setAmountError(false);
                    }}
                    aria-invalid={amountError ? 'true' : undefined}
                    aria-describedby={amountError ? `${id}-amount-err` : undefined}
                  />
                  {amountError ? (
                    <span id={`${id}-amount-err`} className="wf-hint wf-hint--err" role="alert">
                      Escolha um valor de {brl(min)} a {brl(most)}.
                    </span>
                  ) : null}
                </label>
              )}
              <button type="submit" className="wf-btn wf-btn--neon">
                Continuar
              </button>
            </>
          ) : (
            <>
              <p className="wf-pay__line">
                <span>
                  <b>{brl(cents)}</b>, {seats}
                </span>
                <button type="button" className="wf-pay__link" onClick={() => goTo(1)}>
                  Trocar
                </button>
              </p>
              <ContactField {...part} />
              <LegalField {...part} />
              <Turnstile
                ref={turnstile}
                siteKey={props.siteKey}
                action="contribute"
                onToken={(t) => {
                  setToken(t);
                  if (t) setCaptchaDown(false);
                }}
                onError={() => setCaptchaDown(true)}
              />
              {captchaDown || errors.captcha ? (
                <p className="wf-hint wf-hint--err" role="alert">
                  {captchaDown
                    ? 'Não foi possível carregar a verificação anti-robô. Recarregue a página e tente de novo.'
                    : errors.captcha}
                </p>
              ) : null}
              {problem ? (
                <p className="wf-co__error" role="alert">
                  {problem.detail}
                </p>
              ) : null}
              <button type="submit" className="wf-btn wf-btn--neon" disabled={busy}>
                {busy ? 'Gerando Pix…' : `Gerar Pix de ${brl(cents)}`}
              </button>
              <div className="wf-pay__notes">
                <p className="wf-co__trust">
                  <IconLock className="wf-ico" /> Pagamento via Pix pelo Mercado Pago
                </p>
                <p>
                  Se a meta não fechar até {deadline}, o prazo é prorrogado; o dinheiro não é
                  devolvido.
                </p>
              </div>
              <p className="wf-pay__line wf-pay__line--quiet">
                <span>{appearance(buyer, props)}</span>
                <button
                  type="button"
                  className="wf-pay__link"
                  aria-expanded={extras}
                  aria-controls={`${id}-extras`}
                  onClick={() => {
                    setExtras((v) => !v);
                    if (!extras) {
                      // after the fields are shown
                      requestAnimationFrame(() =>
                        form.current
                          ?.querySelector<HTMLElement>('input[name="nickname"], textarea')
                          ?.focus(),
                      );
                    }
                  }}
                >
                  {extras ? 'Fechar' : 'Mudar'}
                  <span className="sr-only"> nome, mensagem e anonimato</span>
                </button>
              </p>
              <div id={`${id}-extras`} className="wf-pay__extras" hidden={!extras}>
                <ExtrasFields {...part} />
              </div>
            </>
          )}
        </form>
      )}
    </div>
  );
}
