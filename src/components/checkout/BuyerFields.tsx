'use client';
import { useId } from 'react';
import type { CheckoutProps } from '@/lib/checkout/types';

/**
 * Who the payment is for (03 §5.3, Q10, Q16), in parts: the e-mail (guests only: the order link and
 * the receipt go there), the legal acceptance, and the extras: name and message for the
 * live, "anônimo" and the supporters' wall. Moderation can hide names and messages.
 */
export type BuyerState = {
  email: string;
  displayName: string;
  anonymous: boolean;
  /** "Aparecer no mural de apoiadores" (2026-11-09), off by default */
  wall: boolean;
  message: string;
  accepted: boolean;
};

export const emptyBuyer: BuyerState = {
  email: '',
  displayName: '',
  anonymous: false,
  wall: false,
  message: '',
  accepted: false,
};

export function buyerPayload(b: BuyerState, props: CheckoutProps) {
  return {
    ...(props.signedIn ? {} : { contactEmail: b.email.trim() }),
    ...(!props.signedIn && b.displayName.trim() ? { displayName: b.displayName.trim() } : {}),
    anonymous: b.anonymous,
    wall: b.wall && !b.anonymous,
    ...(b.message.trim() ? { message: b.message.trim() } : {}),
    legal: props.legal!,
  };
}

type PartProps = {
  props: CheckoutProps;
  value: BuyerState;
  onChange: (b: BuyerState) => void;
  errors: Record<string, string>;
};

/** Guests type an e-mail; signed-in people see which account the order goes to. */
export function ContactField({ props, value, onChange, errors }: PartProps) {
  const id = useId();
  if (props.signedIn) {
    return (
      <p className="wf-pay__account">
        Pedido na conta <b>{props.signedIn.email}</b>
      </p>
    );
  }
  return (
    <label className="wf-pay__field" htmlFor={`${id}-email`}>
      <span>Seu e-mail</span>
      <input
        id={`${id}-email`}
        type="email"
        name="email"
        spellCheck={false}
        autoComplete="email"
        inputMode="email"
        required
        maxLength={254}
        value={value.email}
        onChange={(e) => onChange({ ...value, email: e.target.value })}
        aria-invalid={errors.contactEmail ? 'true' : undefined}
        aria-describedby={errors.contactEmail ? `${id}-email-err` : undefined}
      />
      {errors.contactEmail ? (
        <span id={`${id}-email-err`} className="wf-hint wf-hint--err">
          {errors.contactEmail}
        </span>
      ) : null}
    </label>
  );
}

export function LegalField({ value, onChange, errors }: PartProps) {
  const id = useId();
  return (
    <div>
      <label className="wf-check wf-pay__check">
        <input
          type="checkbox"
          name="legal"
          required
          checked={value.accepted}
          onChange={(e) => onChange({ ...value, accepted: e.target.checked })}
          aria-invalid={errors.legal ? 'true' : undefined}
          aria-describedby={errors.legal ? `${id}-legal-err` : undefined}
        />
        <span>
          Li e aceito os{' '}
          <a href="/privacidade" target="_blank" rel="noopener">
            termos, a privacidade
          </a>{' '}
          e o{' '}
          <a href="/reembolso" target="_blank" rel="noopener">
            reembolso
          </a>
        </span>
      </label>
      {errors.legal ? (
        <p id={`${id}-legal-err`} className="wf-hint wf-hint--err">
          {errors.legal}
        </p>
      ) : null}
    </div>
  );
}

/** How the person shows up on the live, in one line, also while the extras are hidden. */
export function appearance(b: BuyerState, props: CheckoutProps): string {
  if (b.anonymous) return 'Você não aparece na live.';
  if (props.signedIn) return 'Seu @ aparece na live.';
  const name = b.displayName.trim();
  return name ? `Você aparece na live como ${name}.` : 'Você aparece na live como Anônimo.';
}

/** Message, name (guests), "anônimo" and the wall: PayPanel shows them and can hide them. */
export function ExtrasFields({ props, value, onChange, errors }: PartProps) {
  const id = useId();
  const set = <K extends keyof BuyerState>(k: K, v: BuyerState[K]) =>
    onChange({ ...value, [k]: v });
  return (
    <>
      <label className="wf-pay__field" htmlFor={`${id}-msg`}>
        <span className="wf-pay__row">
          <span>Mensagem para a live</span>
          <span className="wf-pay__count">{[...value.message].length}/140</span>
        </span>
        <textarea
          id={`${id}-msg`}
          name="message"
          maxLength={140}
          rows={2}
          value={value.message}
          onChange={(e) => set('message', e.target.value)}
          aria-invalid={errors.message ? 'true' : undefined}
          aria-describedby={errors.message ? `${id}-msg-err` : undefined}
        />
        {errors.message ? (
          <span id={`${id}-msg-err`} className="wf-hint wf-hint--err">
            {errors.message}
          </span>
        ) : null}
      </label>
      {props.signedIn ? null : (
        <label className="wf-pay__field" htmlFor={`${id}-name`}>
          <span>Seu nome na live</span>
          <input
            id={`${id}-name`}
            type="text"
            name="nickname"
            maxLength={24}
            autoComplete="nickname"
            value={value.displayName}
            onChange={(e) => set('displayName', e.target.value)}
            aria-invalid={errors.displayName ? 'true' : undefined}
            aria-describedby={errors.displayName ? `${id}-name-err` : undefined}
          />
          {errors.displayName ? (
            <span id={`${id}-name-err`} className="wf-hint wf-hint--err">
              {errors.displayName}
            </span>
          ) : null}
        </label>
      )}
      <div className="wf-pay__checks">
        <label className="wf-check wf-pay__check">
          <input
            type="checkbox"
            name="anonymous"
            checked={value.anonymous}
            onChange={(e) => set('anonymous', e.target.checked)}
          />
          <span>Ficar anônimo</span>
        </label>
        <label className="wf-check wf-pay__check">
          <input
            type="checkbox"
            name="wall"
            checked={value.wall && !value.anonymous}
            disabled={value.anonymous}
            onChange={(e) => set('wall', e.target.checked)}
          />
          <span>
            Entrar no{' '}
            <a href="/apoiadores" target="_blank" rel="noopener">
              mural<span className="sr-only"> de apoiadores</span>
            </a>
          </span>
        </label>
      </div>
    </>
  );
}

/**
 * What still blocks a payment, checked when the person presses "Gerar Pix" (2026-12-12). The
 * button stays enabled (a greyed-out button doesn't say why), and each missing piece gets a
 * message next to its field; the first one takes the focus. The server checks all of it again.
 */
export function missingBuyer(
  b: BuyerState,
  props: CheckoutProps,
  token: string | null,
): Record<string, string> {
  const out: Record<string, string> = {};
  if (!props.signedIn && !b.email.trim()) {
    out.contactEmail = 'Informe o e-mail que recebe o link do pedido.';
  }
  if (!b.accepted) out.legal = 'Para gerar o Pix, marque que leu e aceita os termos acima.';
  if (!token)
    out.captcha = 'A verificação anti-robô ainda está carregando. Tente de novo em instantes.';
  return out;
}

/** Puts the focus on the first field with a message from missingBuyer. */
export function focusFirstMissing(form: HTMLFormElement, missing: Record<string, string>) {
  const name = missing.contactEmail ? 'email' : missing.legal ? 'legal' : null;
  const el = name ? form.elements.namedItem(name) : null;
  if (el instanceof HTMLElement) el.focus();
}

/** Problem field errors → { path: message } for the inputs above. */
export function fieldErrors(errors: { path: string; message: string }[] | undefined) {
  const out: Record<string, string> = {};
  for (const e of errors ?? []) out[e.path.split('.')[0]!] ??= e.message;
  return out;
}
