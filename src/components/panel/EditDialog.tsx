'use client';

import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { IconClose } from '@/components/ui/icons';

/**
 * The panel's edit window (2026-12-24): a native modal <dialog> with a form. Esc, the ✕ and
 * "Cancelar" leave everything as it was; "Apagar" asks once, in place.
 */
export function EditDialog({
  title,
  children,
  save = 'Salvar',
  onSave,
  onDelete,
  onClose,
}: {
  title: string;
  children: ReactNode;
  save?: string;
  /** false keeps the window open (the problem is said on the page's notice and in `error`) */
  onSave: () => Promise<boolean | string>;
  onDelete?: (() => Promise<boolean>) | undefined;
  onClose: () => void;
}) {
  const id = useId();
  const ref = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const r = await onSave();
    setBusy(false);
    if (r === true) onClose();
    else setError(typeof r === 'string' ? r : 'Não deu para salvar. Confira os campos.');
  }

  return (
    <dialog ref={ref} className="wf-edit" aria-labelledby={`${id}-t`} onClose={onClose}>
      <form onSubmit={(e) => void submit(e)} noValidate>
        <div className="wf-edit__head">
          <h2 id={`${id}-t`}>{title}</h2>
          <button type="button" className="wf-asheet__close" aria-label="Fechar" onClick={onClose}>
            <IconClose className="wf-ico" />
          </button>
        </div>
        <div className="wf-edit__body">{children}</div>
        {error ? (
          <p role="alert" className="wf-edit__error">
            {error}
          </p>
        ) : null}
        <div className="wf-edit__foot">
          <button type="submit" className="wf-btn wf-btn--neon wf-btn--sm" disabled={busy}>
            {busy ? 'Salvando…' : save}
          </button>
          <button type="button" className="wf-btn wf-btn--ghost wf-btn--sm" onClick={onClose}>
            Cancelar
          </button>
          {onDelete ? (
            <button
              type="button"
              className="wf-btn wf-btn--ghost wf-btn--sm wf-edit__del"
              disabled={busy}
              onClick={() => {
                if (!sure) {
                  setSure(true);
                  return;
                }
                setBusy(true);
                void onDelete().then((ok) => {
                  setBusy(false);
                  if (ok) onClose();
                  else setError('Não deu para apagar. Tente de novo.');
                });
              }}
            >
              {sure ? 'Apagar mesmo?' : 'Apagar'}
            </button>
          ) : null}
        </div>
      </form>
    </dialog>
  );
}

/** A labelled field; `wide` takes the whole row. */
export function F({
  label,
  wide,
  children,
}: {
  label: string;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <label className={wide ? 'wf-f is-wide' : 'wf-f'}>
      <span>{label}</span>
      {children}
    </label>
  );
}
