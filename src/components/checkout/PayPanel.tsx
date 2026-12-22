'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { IconClose, IconLock } from '@/components/ui/icons';
import { apiFetch, type Problem } from '@/lib/api-fetch';
import { formatBRL } from '@/lib/catalog/pricing';
import type { PublicCampaign } from '@/lib/catalog/types';
import { firstAmount, quickAmounts } from '@/lib/checkout/amounts';
import type { CheckoutProps } from '@/lib/checkout/types';
import { previewSeats, seatBar, type SeatMap } from '@/lib/seat-map';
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
import { PayRoom, PayRow } from './PaySeats';
import { Turnstile, type TurnstileHandle } from './Turnstile';

type Created = { publicCode: string; accessToken: string };
/** "R$ 10", or "R$ 10,50" when there are centavos */
const brl = (cents: number) => formatBRL(cents).replace(/,00$/, '');

/**
 * "Encha a sala" (2026-12-22, compact since the same day): a small card with the campaign's little
 * cinema, the amounts and one button. The button opens a window (a sheet from the bottom on phones)
 * with the message, the name, the e-mail, the terms and the Pix. Closing it keeps what was typed.
 * On phones a small bar with the row of seats and the same button sits above the menu while the
 * card's own button is above the screen.
 * Whole-real amounts from R$ 5, never above what's left (11 §2.2; the server enforces it).
 */
export function PayPanel({
  to,
  campaign,
  map,
  enters,
  props,
}: {
  /** a campaign, or a movie (2026-12-18: its first contribution opens its campaign) */
  to: { campaignId: string } | { movieId: string };
  campaign: Pick<PublicCampaign, 'goalCents' | 'raisedCents' | 'remainingCents'>;
  map: SeatMap;
  /** "o filme entra", "a série entra"… */
  enters: string;
  props: CheckoutProps;
}) {
  const id = useId();
  const router = useRouter();
  const min = props.contributionMinCents;
  const [remaining, setRemaining] = useState(campaign.remainingCents);
  const quick = quickAmounts(remaining, min);
  const [picked, setPicked] = useState(() => firstAmount(quick));
  const [other, setOther] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  /** the window's content stays once opened: the anti-robot check loads then, and only once */
  const [ready, setReady] = useState(false);
  /** the card's button was scrolled past (phones show the small bar) */
  const [away, setAway] = useState(false);
  const [amountError, setAmountError] = useState(false);
  const [buyer, setBuyer] = useState<BuyerState>(emptyBuyer);
  const [extras, setExtras] = useState(true);
  const [token, setToken] = useState<string | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [busy, setBusy] = useState(false);
  const [captchaDown, setCaptchaDown] = useState(false);
  const [missing, setMissing] = useState<Record<string, string>>({});
  const idem = useRef<string>(crypto.randomUUID());
  const turnstile = useRef<TurnstileHandle>(null);
  const form = useRef<HTMLFormElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const pressedOutside = useRef(false);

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

  const bar = seatBar(
    {
      goalCents: campaign.goalCents,
      raisedCents: campaign.raisedCents,
      remainingCents: remaining,
    },
    valid ? cents : 0,
  );

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      // the title, not a field: on a phone a field would bring the keyboard up over the form
      title.current?.focus();
    }
    if (!open && d.open) d.close();
  }, [open]);

  useEffect(() => {
    const el = form.current?.querySelector('button[type="submit"]');
    if (!el) return;
    // everything under the screen counts as seen, so only "above it" is away, also after a jump
    const seen = new IntersectionObserver(([e]) => setAway(!e!.isIntersecting), {
      rootMargin: '0px 0px 1000000px',
    });
    seen.observe(el);
    return () => seen.disconnect();
  }, []);

  /** An amount that can't be paid: back on the card, with the field that says why. */
  const askAmount = () => {
    setOpen(false);
    setAmountError(true);
    setOther((o) => o ?? String(picked / 100));
    requestAnimationFrame(() => {
      const input = form.current?.querySelector<HTMLElement>('input[name="amount"]');
      input?.scrollIntoView({ block: 'center' });
      input?.focus();
    });
  };

  const contribute = () => {
    if (!valid) {
      askAmount();
      return;
    }
    setReady(true);
    setProblem(null);
    setOpen(true);
  };

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    if (!valid) {
      askAmount();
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

  const button = valid ? `Contribuir com ${brl(cents)}` : 'Contribuir';
  const payable = remaining >= min;

  return (
    <div className="wf-pay">
      <div className="wf-pay__head">
        <h2>Encha a sala</h2>
        <p>
          <b>{brl(campaign.raisedCents)}</b> de {brl(campaign.goalCents)}
        </p>
      </div>
      <PayRoom map={map} label={label} preview={preview} />

      {payable ? (
        <form
          ref={form}
          className="wf-pay__form"
          onSubmit={(e) => {
            e.preventDefault();
            contribute();
          }}
          noValidate
        >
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
            <label className="wf-pay__field" htmlFor={`${id}-amount`}>
              <span>
                De {brl(min)} a {brl(most)}, em reais inteiros
              </span>
              <input
                id={`${id}-amount`}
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
          <button type="submit" className="wf-btn wf-btn--neon" aria-haspopup="dialog">
            {button}
          </button>
        </form>
      ) : (
        <p className="wf-pay__line">
          {remaining > 0
            ? `Faltam só ${formatBRL(remaining)}, menos que a contribuição mínima. O streamer fecha a campanha por aqui.`
            : 'Os últimos lugares estão reservados, esperando o Pix. Se um pagamento não for feito, eles voltam a abrir.'}
        </p>
      )}

      <dialog
        ref={dialog}
        className="wf-paydlg"
        aria-labelledby={`${id}-title`}
        onClose={() => setOpen(false)}
        onPointerDown={(e) => {
          pressedOutside.current = e.target === dialog.current;
        }}
        onClick={(e) => {
          // a press that starts and ends on the backdrop closes; selecting text past the edge doesn't
          if (pressedOutside.current && e.target === dialog.current) setOpen(false);
        }}
      >
        {ready ? (
          <form className="wf-paydlg__in wf-pay__form" onSubmit={submit} noValidate>
            <div className="wf-pay__head">
              <h2 id={`${id}-title`} ref={title} tabIndex={-1}>
                <b>{valid ? brl(cents) : ''}</b>, {seats}
              </h2>
              <button
                type="button"
                className="wf-paydlg__close"
                aria-label="Fechar"
                onClick={() => setOpen(false)}
              >
                <IconClose className="wf-ico" />
              </button>
            </div>
            <PayRow seats={bar} />
            <div className="wf-pay__extras">
              <p className="wf-pay__who">
                <span>{appearance(buyer, props)}</span>
                <button
                  type="button"
                  className="wf-pay__link"
                  aria-expanded={extras}
                  aria-controls={`${id}-extras`}
                  onClick={() => setExtras((v) => !v)}
                >
                  {extras ? 'Esconder' : 'Mostrar'}
                  <span className="sr-only"> nome, mensagem e anonimato</span>
                </button>
              </p>
              <div id={`${id}-extras`} className="wf-pay__fold" hidden={!extras}>
                <ExtrasFields {...part} />
              </div>
            </div>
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
            <p className="wf-pay__note">
              <IconLock className="wf-ico" /> Pagamento via Pix pelo Mercado Pago. Se a sala não
              encher no prazo, ele é prorrogado. Confira a{' '}
              <a href="/reembolso" target="_blank" rel="noopener">
                seção de reembolsos
              </a>{' '}
              para mais informações.
            </p>
          </form>
        ) : null}
      </dialog>

      {away && payable
        ? createPortal(
            // on the page itself, above what follows the title; the class keeps it lavender
            <div className="wf-paybar wf-panel--pay">
              <PayRow seats={bar} />
              <button
                type="button"
                className="wf-btn wf-btn--neon"
                aria-haspopup="dialog"
                onClick={contribute}
              >
                {button}
              </button>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
