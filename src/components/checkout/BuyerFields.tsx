'use client';
import { useEffect, useId, useRef, useState } from 'react';
import { IconPlus } from '@/components/ui/icons';
import type { CheckoutProps } from '@/lib/checkout/types';

/**
 * Buyer part shared by both checkout forms (03 §5.3, Q10, Q16): contact e-mail for guests (the
 * order link and receipt), an optional public name for guests (shown only after moderation), the
 * "anônimo" choice, an optional message for the stream (shown at once; moderators can hide it), and acceptance of the legal
 * texts.
 */
export type BuyerState = {
  email: string;
  displayName: string;
  anonymous: boolean;
  /** "Quero aparecer no mural de apoiadores" (2026-11-09), off by default */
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

/** All of it, in order (the contribution form). */
export function BuyerFields(p: PartProps) {
  return (
    <div className="wf-co__buyer">
      <ContactFields {...p} />
      <ExtrasFields {...p} />
      <ConsentFields {...p} />
    </div>
  );
}

/**
 * The same fields in parts (2026-12-12), so the movie checkout can lay them out in columns: who
 * the order is for, the optional name and message (folded, ExtrasFields), and the choices plus
 * the legal acceptance.
 */
export function ContactFields({ props, value, onChange, errors }: PartProps) {
  const id = useId();
  const set = <K extends keyof BuyerState>(k: K, v: BuyerState[K]) =>
    onChange({ ...value, [k]: v });
  return (
    <div className="wf-co__buyer">
      {props.signedIn ? (
        <p className="wf-co__muted">
          Pedido na sua conta <b>{props.signedIn.email}</b>. O comprovante e o link do pedido ficam
          em Perfil.
        </p>
      ) : (
        <>
          <label className="wf-field" htmlFor={`${id}-email`}>
            <span>E-mail para o pedido</span>
            <input
              id={`${id}-email`}
              className="wf-input"
              type="email"
              name="email"
              spellCheck={false}
              autoComplete="email"
              inputMode="email"
              required
              maxLength={254}
              value={value.email}
              onChange={(e) => set('email', e.target.value)}
              aria-invalid={errors.contactEmail ? 'true' : undefined}
              aria-describedby={`${id}-email-hint`}
            />
            <span
              id={`${id}-email-hint`}
              className={errors.contactEmail ? 'wf-hint wf-hint--err' : 'wf-hint'}
            >
              {errors.contactEmail ?? 'Usamos só para o link do pedido. Não precisa de login.'}
            </span>
          </label>
        </>
      )}
    </div>
  );
}

/** "Seu nome na live" for guests (signed-in people use their account's name). */
export function NameField({ value, onChange, errors }: PartProps) {
  const id = useId();
  const set = <K extends keyof BuyerState>(k: K, v: BuyerState[K]) =>
    onChange({ ...value, [k]: v });
  return (
    <div className="wf-co__buyer">
      <label className="wf-field" htmlFor={`${id}-name`}>
        <span>Seu nome na live (opcional)</span>
        <input
          id={`${id}-name`}
          className="wf-input"
          type="text"
          name="nickname"
          maxLength={24}
          autoComplete="nickname"
          value={value.displayName}
          onChange={(e) => set('displayName', e.target.value)}
          aria-invalid={errors.displayName ? 'true' : undefined}
          aria-describedby={`${id}-name-hint`}
        />
        <span
          id={`${id}-name-hint`}
          className={errors.displayName ? 'wf-hint wf-hint--err' : 'wf-hint'}
        >
          {errors.displayName ??
            'Aparece na live junto com o filme. Sem nome: “Anônimo”. A moderação pode ocultar nomes ofensivos.'}
        </span>
      </label>
    </div>
  );
}

/**
 * The optional name and message, folded behind one link (2026-12-12, revenue-centric-design:
 * every visible field costs conversions). Open from the start when either has a value or an
 * error; opening moves the focus to the first field.
 */
export function ExtrasFields(p: PartProps) {
  const { props, value, errors } = p;
  const has = Boolean(value.displayName || value.message || errors.displayName || errors.message);
  const [open, setOpen] = useState(false);
  const wantFocus = useRef(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open || !wantFocus.current) return;
    wantFocus.current = false;
    box.current?.querySelector<HTMLElement>('input, textarea')?.focus();
  }, [open]);
  if (!open && !has) {
    return (
      <button
        type="button"
        className="wf-co__more"
        aria-expanded="false"
        onClick={() => {
          wantFocus.current = true;
          setOpen(true);
        }}
      >
        <IconPlus className="wf-ico" />
        <span>
          {props.signedIn ? 'Adicionar mensagem para a live' : 'Adicionar nome e mensagem'}{' '}
          <span className="wf-co__muted">(opcional)</span>
        </span>
      </button>
    );
  }
  return (
    <div ref={box} className="wf-co__buyer">
      {props.signedIn ? null : <NameField {...p} />}
      <MessageField {...p} />
    </div>
  );
}

export function MessageField({ value, onChange, errors }: PartProps) {
  const id = useId();
  const set = <K extends keyof BuyerState>(k: K, v: BuyerState[K]) =>
    onChange({ ...value, [k]: v });
  return (
    <div className="wf-co__buyer">
      <label className="wf-field" htmlFor={`${id}-msg`}>
        <span className="wf-field__row">
          <span>Mensagem para a live (opcional)</span>
          <span className="wf-co__muted">{[...value.message].length}/140</span>
        </span>
        <textarea
          id={`${id}-msg`}
          className="wf-input wf-co__msg"
          name="message"
          maxLength={140}
          rows={2}
          value={value.message}
          onChange={(e) => set('message', e.target.value)}
          aria-invalid={errors.message ? 'true' : undefined}
          aria-describedby={`${id}-msg-hint`}
        />
        <span id={`${id}-msg-hint`} className={errors.message ? 'wf-hint wf-hint--err' : 'wf-hint'}>
          {errors.message ??
            'Aparece na live quando o filme passar. A moderação pode ocultar mensagens ofensivas.'}
        </span>
      </label>
    </div>
  );
}

export function ConsentFields({ value, onChange, errors }: PartProps) {
  const id = useId();
  const set = <K extends keyof BuyerState>(k: K, v: BuyerState[K]) =>
    onChange({ ...value, [k]: v });
  return (
    <div className="wf-co__buyer">
      <label className="wf-check">
        <input
          type="checkbox"
          checked={value.anonymous}
          onChange={(e) => set('anonymous', e.target.checked)}
        />
        <span>Patrocinar anonimamente (seu nome não aparece no site nem na live)</span>
      </label>
      <label className="wf-check">
        <input
          type="checkbox"
          checked={value.wall && !value.anonymous}
          disabled={value.anonymous}
          onChange={(e) => set('wall', e.target.checked)}
        />
        <span>
          Quero aparecer no{' '}
          <a href="/apoiadores" target="_blank" rel="noopener">
            mural de apoiadores
          </a>{' '}
          com meu nome (opcional)
        </span>
      </label>
      <label className="wf-check">
        <input
          type="checkbox"
          name="legal"
          required
          checked={value.accepted}
          onChange={(e) => set('accepted', e.target.checked)}
          aria-invalid={errors.legal ? 'true' : undefined}
          aria-describedby={errors.legal ? `${id}-legal-err` : undefined}
        />
        <span>
          Li e aceito os{' '}
          <a href="/privacidade" target="_blank" rel="noopener">
            Termos de uso e a Política de privacidade
          </a>{' '}
          e a{' '}
          <a href="/reembolso" target="_blank" rel="noopener">
            Termo de reembolso
          </a>{' '}
          (reembolso só nos casos previstos no termo).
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
