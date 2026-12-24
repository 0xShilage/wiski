'use client';

import { useState } from 'react';
import { Blocks, useEditing, type Block } from '@/components/panel/Blocks';
import { QuickAdd, Row } from '@/components/panel/bits';
import { ColorBar, Dot, Empty, NoticeLine, useColors } from '@/components/panel/Colors';
import { EditDialog, F } from '@/components/panel/EditDialog';
import { useNotice, usePrefs, useRecords } from '@/components/panel/records';
import { cap, fullDay, longDay } from '@/lib/panel/days';
import { howLong, nextDate } from '@/lib/personal/logic';
import type { Area, PersonalData, PersonalPrefs, PersonalRecordView } from '@/lib/personal/schema';
import { AreaSelect, AreasButton, areaDim, areaLabel } from './areas';

type Kind = 'goal' | 'list' | 'date' | 'document';
type Edit = {
  kind: Kind;
  id?: string;
  title: string;
  area: string;
  day: string;
  yearly: boolean;
  year: string;
  /** one step or item per line */
  text: string;
};
const NAMES: Record<Kind, [string, string]> = {
  goal: ['Nova meta', 'Meta'],
  list: ['Nova lista', 'Lista'],
  date: ['Nova data', 'Data para lembrar'],
  document: ['Novo documento', 'Documento'],
};

export function Plans({
  now,
  areas: initialAreas,
  prefs: initialPrefs,
  records,
}: {
  now: string;
  areas: Area[];
  prefs: PersonalPrefs;
  records: { [K in Kind | 'diary']: PersonalRecordView<K>[] };
}) {
  const { page, setPage, setNow } = usePrefs(initialPrefs, 'planos');
  const [areas, setAreas] = useState(initialAreas);
  const { notice, say, fail } = useNotice();
  const goals = useRecords<PersonalData<'goal'>>('personal/goal', records.goal, fail);
  const lists = useRecords<PersonalData<'list'>>('personal/list', records.list, fail);
  const dates = useRecords<PersonalData<'date'>>('personal/date', records.date, fail);
  const docs = useRecords<PersonalData<'document'>>('personal/document', records.document, fail);
  const diary = useRecords<PersonalData<'diary'>>('personal/diary', records.diary, fail);
  const { editing, button } = useEditing();
  const [edit, setEdit] = useState<Edit | null>(null);
  const colors = useColors(
    [
      areaDim(areas),
      {
        id: 'perto',
        label: 'O que está perto',
        values: [
          { id: 'mes', label: 'Neste mês', color: 'coral' },
          { id: 'tres', label: 'Em 3 meses', color: 'ambar' },
          { id: 'longe', label: 'Depois', color: 'azul' },
          { id: 'sem', label: 'Sem data', color: 'claro' },
        ],
      },
    ],
    page,
    setPage,
  );
  const near = (day: string | null) => {
    if (!day) return 'sem';
    const n = (Date.parse(day) - Date.parse(now)) / 86_400_000;
    return n <= 31 ? 'mes' : n <= 92 ? 'tres' : 'longe';
  };

  const year = Number(now.slice(0, 4));
  const blank = (kind: Kind): Edit => ({
    kind,
    title: '',
    area: areas[0]!.id,
    day: '',
    yearly: false,
    // in the last months of a year, a new goal is for the next
    year: String(Number(now.slice(5, 7)) >= 11 ? year + 1 : year),
    text: '',
  });
  const recordsOf = { goal: goals, list: lists, date: dates, document: docs };

  /** Typed lines back into steps; a step that was already there keeps its tick. */
  const linesOf = (text: string, old: { text: string; done: boolean }[]) =>
    text
      .split('\n')
      .map((t) => t.trim().slice(0, 120))
      .filter(Boolean)
      .slice(0, 60)
      .map((t) => ({ text: t, done: old.find((o) => o.text === t)?.done ?? false }));

  async function save(e: Edit): Promise<boolean | string> {
    const title = e.title.trim();
    if (!title) return 'Dê um nome.';
    const base = { title, area: e.area };
    const put = <D,>(
      rec: {
        add: (d: Partial<D>) => Promise<unknown>;
        change: (id: string, d: Partial<D>) => Promise<boolean>;
      },
      data: Partial<D>,
    ) => (e.id ? rec.change(e.id, data) : rec.add(data).then(Boolean));
    if (e.kind === 'goal') {
      const steps = linesOf(e.text, goals.list.find((g) => g.id === e.id)?.data.steps ?? []);
      if (!steps.length) return 'Escreva pelo menos um passo.';
      const y = Number(e.year);
      if (!Number.isInteger(y) || y < 2026 || y > 2100) return 'Escreva o ano, assim: 2027';
      return put(goals, { ...base, year: y, steps });
    }
    if (e.kind === 'list') {
      const items = linesOf(e.text, lists.list.find((g) => g.id === e.id)?.data.items ?? []);
      return put(lists, { ...base, items });
    }
    if (!e.day) return 'Escolha o dia.';
    if (e.kind === 'date') return put(dates, { ...base, day: e.day, yearly: e.yearly });
    return put(docs, { ...base, expires: e.day });
  }

  function open(kind: Kind, id: string) {
    const r = recordsOf[kind].list.find((x) => x.id === id);
    if (!r) return;
    const d = r.data as Partial<
      PersonalData<'goal'> & PersonalData<'list'> & PersonalData<'date'> & PersonalData<'document'>
    > & { title: string; area: string };
    setEdit({
      ...blank(kind),
      id,
      title: d.title,
      area: d.area,
      day: d.day ?? d.expires ?? '',
      yearly: !!d.yearly,
      year: String(d.year ?? year),
      text: (d.steps ?? d.items ?? []).map((s) => s.text).join('\n'),
    });
  }

  const add = (kind: Kind, label: string) => (
    <button type="button" className="wf-linkbtn" onClick={() => setEdit(blank(kind))}>
      {label}
    </button>
  );
  const painted = [
    ...goals.list.map((r) => ({ r, rec: goals })),
    ...lists.list.map((r) => ({ r, rec: lists })),
    ...dates.list.map((r) => ({ r, rec: dates })),
    ...docs.list.map((r) => ({ r, rec: docs })),
  ].filter((x) => x.r.data.color);
  const coming = dates.list
    .map((d) => ({ d, on: nextDate(d.data, now) }))
    .sort((a, b) => (a.on ?? '9999').localeCompare(b.on ?? '9999'));

  const blocks: Block[] = [
    {
      id: 'metas',
      title: 'Metas',
      wide: true,
      extra: add('goal', 'Nova meta'),
      body: goals.list.length ? (
        <ul className="wf-goals">
          {goals.list.map((g) => {
            const item = { color: g.data.color, tags: { area: g.data.area, perto: 'sem' } };
            const done = g.data.steps.filter((s) => s.done).length;
            return (
              <li key={g.id}>
                <div className="wf-goals__head">
                  <Dot
                    colors={colors}
                    item={item}
                    name={g.data.title}
                    onPaint={(color) => void goals.change(g.id, { color })}
                  />
                  <button
                    type="button"
                    className="wf-lines__name"
                    onClick={() => open('goal', g.id)}
                  >
                    {g.data.title}
                    <small>
                      {areaLabel(areas, g.data.area)}, {g.data.year}
                    </small>
                  </button>
                  <span>
                    {done} de {g.data.steps.length}
                  </span>
                </div>
                <ul className="wf-goals__steps" data-cor={colors.colorOf(item)}>
                  {g.data.steps.map((s, i) => (
                    <li key={i}>
                      <button
                        type="button"
                        aria-pressed={s.done}
                        onClick={() =>
                          void goals.change(g.id, {
                            steps: g.data.steps.map((x, j) =>
                              j === i ? { ...x, done: !x.done } : x,
                            ),
                          })
                        }
                      >
                        {s.text}
                      </button>
                    </li>
                  ))}
                </ul>
              </li>
            );
          })}
        </ul>
      ) : (
        <Empty>Quebre uma meta em passos e marque cada um.</Empty>
      ),
    },
    ...lists.list.map((l): Block => {
      const item = { color: l.data.color, tags: { area: l.data.area, perto: 'sem' } };
      const set = (items: { text: string; done: boolean }[]) => lists.change(l.id, { items });
      return {
        id: l.id,
        title: l.data.title,
        extra: (
          <button type="button" className="wf-linkbtn" onClick={() => open('list', l.id)}>
            Editar<span className="sr-only"> {l.data.title}</span>
          </button>
        ),
        body: (
          <>
            <QuickAdd
              label={`Item de ${l.data.title}`}
              placeholder="Mais um item"
              onAdd={(text) => {
                if (l.data.items.length >= 60) {
                  fail('Uma lista vai até 60 itens.');
                  return Promise.resolve(false);
                }
                return set([...l.data.items, { text, done: false }]);
              }}
            />
            {l.data.items.length ? (
              <ul className="wf-lines wf-lines--tight">
                {l.data.items.map((t, i) => (
                  <Row
                    key={i}
                    colors={colors}
                    item={item}
                    name={t.text}
                    done={t.done}
                    onTick={() =>
                      void set(l.data.items.map((x, j) => (j === i ? { ...x, done: !x.done } : x)))
                    }
                    onPaint={(color) => void lists.change(l.id, { color })}
                  />
                ))}
              </ul>
            ) : null}
            {l.data.items.some((t) => t.done) ? (
              <button
                type="button"
                className="wf-linkbtn"
                onClick={() => void set(l.data.items.filter((t) => !t.done))}
              >
                Limpar os marcados
              </button>
            ) : null}
          </>
        ),
      };
    }),
    {
      id: 'datas',
      title: 'Datas para lembrar',
      extra: add('date', 'Nova data'),
      body: coming.length ? (
        <ul className="wf-lines">
          {coming.map(({ d, on }) => (
            <Row
              key={d.id}
              colors={colors}
              item={{ color: d.data.color, tags: { area: d.data.area, perto: near(on) } }}
              name={d.data.title}
              sub={`${fullDay(on ?? d.data.day)}${d.data.yearly ? ', todo ano' : ''}`}
              onPaint={(color) => void dates.change(d.id, { color })}
              onOpen={() => open('date', d.id)}
            >
              {on ? howLong(now, on) : 'passou'}
            </Row>
          ))}
        </ul>
      ) : (
        <Empty>Aniversários, provas, o fim de um contrato.</Empty>
      ),
    },
    {
      id: 'documentos',
      title: 'Documentos que vencem',
      extra: add('document', 'Novo'),
      body: (
        <>
          {docs.list.length ? (
            <ul className="wf-lines">
              {[...docs.list]
                .sort((a, b) => a.data.expires.localeCompare(b.data.expires))
                .map((d) => (
                  <Row
                    key={d.id}
                    colors={colors}
                    item={{
                      color: d.data.color,
                      tags: { area: d.data.area, perto: near(d.data.expires) },
                    }}
                    name={d.data.title}
                    sub={`${d.data.expires < now ? 'Venceu' : 'Vence'} em ${fullDay(d.data.expires)}`}
                    onPaint={(color) => void docs.change(d.id, { color })}
                    onOpen={() => open('document', d.id)}
                  >
                    {d.data.expires < now ? 'vencido' : howLong(now, d.data.expires)}
                  </Row>
                ))}
            </ul>
          ) : (
            <Empty>Passaporte, carteira, seguro.</Empty>
          )}
          <p className="wf-muted text-sm">Só o nome e a data. Não guarde o número aqui.</p>
        </>
      ),
    },
    {
      id: 'diario',
      title: 'Diário',
      body: (
        <Diary
          now={now}
          entries={diary.list}
          onSave={async (text) => {
            const today = diary.list.find((d) => d.data.day === now);
            const ok = today
              ? await diary.change(today.id, { text })
              : !!(await diary.add({ day: now, text }));
            if (ok) say('Guardado no diário.');
            return ok;
          }}
          onRemove={(id) => diary.remove(id)}
        />
      ),
    },
  ];

  return (
    <>
      <div className="wf-bar">
        <p className="wf-muted">Metas, listas, datas e o diário. Só você vê.</p>
        <div className="wf-bar__end">
          <AreasButton areas={areas} setNow={setNow} onSaved={setAreas} />
          {button}
          <button
            type="button"
            className="wf-btn wf-btn--neon wf-btn--sm"
            onClick={() => setEdit(blank('list'))}
          >
            Nova lista
          </button>
        </div>
      </div>
      <ColorBar
        colors={colors}
        painted={painted.length}
        onClear={() => painted.forEach((x) => void x.rec.change(x.r.id, { color: null }))}
      />
      <NoticeLine notice={notice} />
      <Blocks editing={editing} prefs={page} setPage={setPage} blocks={blocks} />
      {edit ? (
        <EditDialog
          title={NAMES[edit.kind][edit.id ? 1 : 0]}
          onClose={() => setEdit(null)}
          onSave={() => save(edit)}
          onDelete={edit.id ? () => recordsOf[edit.kind].remove(edit.id!) : undefined}
        >
          <F label="Nome" wide>
            <input
              className="wf-input"
              autoFocus
              maxLength={80}
              value={edit.title}
              onChange={(e) => setEdit({ ...edit, title: e.target.value })}
            />
          </F>
          <F label="Área">
            <AreaSelect
              areas={areas}
              value={edit.area}
              onChange={(area) => setEdit({ ...edit, area })}
            />
          </F>
          {edit.kind === 'goal' ? (
            <F label="Ano">
              <input
                className="wf-input"
                inputMode="numeric"
                maxLength={4}
                value={edit.year}
                onChange={(e) => setEdit({ ...edit, year: e.target.value })}
              />
            </F>
          ) : null}
          {edit.kind === 'date' || edit.kind === 'document' ? (
            <F label={edit.kind === 'date' ? 'Dia' : 'Vence em'}>
              <input
                className="wf-input"
                type="date"
                value={edit.day}
                onChange={(e) => setEdit({ ...edit, day: e.target.value })}
              />
            </F>
          ) : null}
          {edit.kind === 'date' ? (
            <label className="wf-f--check">
              <input
                type="checkbox"
                checked={edit.yearly}
                onChange={(e) => setEdit({ ...edit, yearly: e.target.checked })}
              />
              Todo ano
            </label>
          ) : null}
          {edit.kind === 'goal' || edit.kind === 'list' ? (
            <F label={edit.kind === 'goal' ? 'Passos, um por linha' : 'Itens, um por linha'} wide>
              <textarea
                className="wf-input"
                rows={6}
                value={edit.text}
                onChange={(e) => setEdit({ ...edit, text: e.target.value })}
              />
            </F>
          ) : null}
        </EditDialog>
      ) : null}
    </>
  );
}

function Diary({
  now,
  entries,
  onSave,
  onRemove,
}: {
  now: string;
  entries: PersonalRecordView<'diary'>[];
  onSave: (text: string) => Promise<boolean>;
  onRemove: (id: string) => Promise<boolean>;
}) {
  const today = entries.find((e) => e.data.day === now);
  const [text, setText] = useState(today?.data.text ?? '');
  const [busy, setBusy] = useState(false);
  const old = entries
    .filter((e) => e.data.day !== now)
    .sort((a, b) => b.data.day.localeCompare(a.data.day));
  return (
    <>
      <form
        className="wf-diary"
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim() || busy) return;
          setBusy(true);
          void onSave(text.trim()).then(() => setBusy(false));
        }}
      >
        <F label={`${cap(longDay(now))}. Só você lê.`} wide>
          <textarea
            className="wf-input"
            rows={4}
            maxLength={4000}
            placeholder="O que valeu o dia?"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </F>
        <button type="submit" className="wf-btn wf-btn--ghost wf-btn--sm" disabled={busy}>
          {busy ? 'Guardando…' : 'Guardar'}
        </button>
      </form>
      {old.length ? (
        <details className="wf-diary__old">
          <summary>{old.length === 1 ? 'Um dia guardado' : `${old.length} dias guardados`}</summary>
          {old.map((e) => (
            <article key={e.id}>
              <h3>{cap(fullDay(e.data.day))}</h3>
              <p>{e.data.text}</p>
              <DeleteEntry onRemove={() => onRemove(e.id)} />
            </article>
          ))}
        </details>
      ) : null}
    </>
  );
}

function DeleteEntry({ onRemove }: { onRemove: () => Promise<boolean> }) {
  const [sure, setSure] = useState(false);
  return (
    <button
      type="button"
      className="wf-linkbtn"
      onClick={() => {
        if (sure) void onRemove();
        else setSure(true);
      }}
    >
      {sure ? 'Apagar mesmo?' : 'Apagar'}
    </button>
  );
}
