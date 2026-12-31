'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { QuickAdd } from '@/components/panel/bits';
import { Empty } from '@/components/panel/Colors';
import { useRecords, type Records } from '@/components/panel/records';
import { IconClose } from '@/components/ui/icons';
import type { PersonalData, PersonalRecordView } from '@/lib/personal/schema';

type Note = PersonalData<'note'>;
type View = PersonalRecordView<'note'>;
/** kept this long after the last key; leaving the field keeps it at once */
const WAIT_MS = 1200;

/**
 * A person's notes, and lists when `lists` is on (2026-12-30): beside the tasks in Rotina and
 * beside the posts in Criar. Written in place and kept by themselves, encrypted, only the owner's.
 */
export function Notes({
  place,
  title,
  hint,
  empty,
  lists = false,
  initial,
  fail,
}: {
  place: Note['place'];
  title: string;
  hint: string;
  empty: string;
  lists?: boolean;
  /** the person's notes of every place */
  initial: View[];
  fail: (text: string) => void;
}) {
  const notes = useRecords<Note>('personal/note', initial, fail);
  const [fresh, setFresh] = useState<string | null>(null);
  const here = notes.list.filter((n) => n.data.place === place).reverse();
  const create = async (items: Note['items']) => {
    const n = await notes.add({ place, title: '', text: '', items });
    if (n) setFresh(n.id);
  };
  const id = `notas-${place}`;
  return (
    <section className="wf-block wf-notes" aria-labelledby={id}>
      <div className="wf-block__head">
        <h2 id={id}>{title}</h2>
        <div className="wf-notes__new">
          <button
            type="button"
            className="wf-btn wf-btn--ghost wf-btn--sm"
            disabled={notes.busy}
            onClick={() => void create(null)}
          >
            Nova anotação
          </button>
          {lists ? (
            <button
              type="button"
              className="wf-btn wf-btn--ghost wf-btn--sm"
              disabled={notes.busy}
              onClick={() => void create([])}
            >
              Nova lista
            </button>
          ) : null}
        </div>
      </div>
      <p className="wf-muted text-sm">{hint}</p>
      {here.length ? (
        <ul className="wf-notes__list">
          {here.map((n) => (
            <NoteCard key={n.id} note={n} notes={notes} fresh={n.id === fresh} fail={fail} />
          ))}
        </ul>
      ) : (
        <Empty>{empty}</Empty>
      )}
    </section>
  );
}

function NoteCard({
  note,
  notes,
  fresh,
  fail,
}: {
  note: View;
  notes: Records<Note>;
  fresh: boolean;
  fail: (text: string) => void;
}) {
  const [state, setState] = useState<'' | 'salvando' | 'salvo' | 'erro'>('');
  const [sure, setSure] = useState(false);
  const { items } = note.data;
  const what = items ? 'lista' : 'anotação';
  const name = note.data.title || (items ? 'Lista sem nome' : 'Anotação sem nome');
  const { change } = notes;
  const keep = useCallback(
    async (patch: Partial<Note>) => {
      setState('salvando');
      const ok = await change(note.id, patch);
      setState(ok ? 'salvo' : 'erro');
      return ok;
    },
    [change, note.id],
  );
  return (
    <li>
      <KeptField
        label={`Nome da ${what}`}
        placeholder={items ? 'Nome da lista' : 'Título (opcional)'}
        className="wf-notes__title"
        max={80}
        value={note.data.title}
        focus={fresh && !!items}
        field="title"
        keep={keep}
      />
      {items ? (
        <>
          {items.length ? (
            <ul className="wf-lines wf-lines--tight">
              {items.map((t, i) => (
                <li key={i} className={t.done ? 'is-done' : undefined}>
                  <input
                    type="checkbox"
                    className="wf-tick"
                    aria-label={t.text}
                    checked={t.done}
                    onChange={() =>
                      void keep({
                        items: items.map((x, j) => (j === i ? { ...x, done: !x.done } : x)),
                      })
                    }
                  />
                  <span className="wf-lines__name">{t.text}</span>
                  <button
                    type="button"
                    className="wf-notes__x"
                    aria-label={`Tirar ${t.text}`}
                    onClick={() => void keep({ items: items.filter((_, j) => j !== i) })}
                  >
                    <IconClose className="wf-ico" />
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          <QuickAdd
            label={`Item de ${name}`}
            placeholder="Mais um item"
            onAdd={(text) => {
              if (items.length >= 60) {
                fail('Uma lista vai até 60 itens.');
                return Promise.resolve(false);
              }
              return keep({ items: [...items, { text, done: false }] });
            }}
          />
        </>
      ) : (
        <KeptField
          label={`Texto de ${name}`}
          placeholder="Escreva aqui"
          className="wf-notes__text"
          max={4000}
          area
          value={note.data.text}
          focus={fresh}
          field="text"
          keep={keep}
        />
      )}
      <div className="wf-notes__foot">
        <span role="status">
          {state === 'salvando'
            ? 'Salvando…'
            : state === 'salvo'
              ? 'Salvo'
              : state === 'erro'
                ? 'Não salvou. Mude algo para tentar de novo.'
                : ''}
        </span>
        <button
          type="button"
          className="wf-linkbtn"
          onClick={() => {
            if (!sure) setSure(true);
            else void notes.remove(note.id);
          }}
          onBlur={() => setSure(false)}
        >
          {sure ? 'Apagar mesmo?' : 'Apagar'}
          <span className="sr-only"> {name}</span>
        </button>
      </div>
    </li>
  );
}

/** A field that keeps itself: a moment after the last key, on leaving it, and on leaving the page. */
function KeptField({
  label,
  placeholder,
  className,
  max,
  area = false,
  value,
  focus,
  field,
  keep,
}: {
  label: string;
  placeholder: string;
  className: string;
  max: number;
  area?: boolean;
  value: string;
  focus: boolean;
  field: 'title' | 'text';
  keep: (patch: Partial<Note>) => Promise<boolean>;
}) {
  const [text, setText] = useState(value);
  const waiting = useRef<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const flush = useCallback(() => {
    window.clearTimeout(timer.current);
    const next = waiting.current;
    if (next === null) return;
    waiting.current = null;
    void keep({ [field]: next }).then((ok) => {
      // not kept: the next key or leaving the field tries it again
      if (!ok) waiting.current ??= next;
    });
  }, [keep, field]);
  useEffect(() => {
    const hide = () => document.visibilityState === 'hidden' && flush();
    document.addEventListener('visibilitychange', hide);
    return () => {
      document.removeEventListener('visibilitychange', hide);
      flush();
    };
  }, [flush]);
  const props = {
    'aria-label': label,
    placeholder,
    className,
    maxLength: max,
    value: text,
    autoFocus: focus,
    onBlur: flush,
    onChange: (e: { target: { value: string } }) => {
      setText(e.target.value);
      waiting.current = e.target.value;
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(flush, WAIT_MS);
    },
  };
  return area ? <textarea rows={4} {...props} /> : <input autoComplete="off" {...props} />;
}
