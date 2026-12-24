'use client';

import { useState } from 'react';
import { IconChevronLeft, IconChevronRight, IconMinus, IconPlus } from '@/components/ui/icons';
import { Blocks, useEditing } from '@/components/panel/Blocks';
import { Bar, Row } from '@/components/panel/bits';
import { ColorBar, Empty, NoticeLine, Tickets, useColors } from '@/components/panel/Colors';
import { EditDialog, F } from '@/components/panel/EditDialog';
import { brl, fromCents, toCents } from '@/components/panel/money';
import { useNotice, usePrefs, useRecords } from '@/components/panel/records';
import { addMonthKey, monthKeyOf, monthName, monthShort, nearDay } from '@/lib/panel/days';
import { billsOf, monthMoney, projection, type BudgetLine } from '@/lib/personal/logic';
import type { PersonalData, PersonalPrefs, PersonalRecordView } from '@/lib/personal/schema';

type Kind = 'category' | 'expense' | 'bill' | 'income' | 'saving';
type Edit = {
  kind: Kind;
  id?: string;
  title: string;
  value: string;
  goal: string;
  category: string;
  day: string;
  dueDay: string;
  fixed: boolean;
  monthly: boolean;
  until: string;
};

const STATE = { dentro: 'Dentro', perto: 'Perto do limite', passou: 'Passou' } as const;
const NAMES: Record<Kind, [string, string]> = {
  category: ['Nova categoria', 'Categoria'],
  expense: ['Lançar gasto', 'Gasto'],
  bill: ['Nova conta do mês', 'Conta do mês'],
  income: ['Lançar o que entrou', 'O que entrou'],
  saving: ['Nova meta', 'Meta'],
};
const STARTERS = [
  ['Moradia', true],
  ['Comida', false],
  ['Transporte', false],
  ['Estudos', true],
  ['Lazer', false],
  ['Saúde', false],
] as const;

export function Money({
  now,
  prefs: initialPrefs,
  records,
}: {
  now: string;
  prefs: PersonalPrefs;
  records: { [K in Kind]: PersonalRecordView<K>[] };
}) {
  const { page, setPage } = usePrefs(initialPrefs, 'financas');
  const { notice, say, fail } = useNotice();
  const cats = useRecords<PersonalData<'category'>>('personal/category', records.category, fail);
  const spent = useRecords<PersonalData<'expense'>>('personal/expense', records.expense, fail);
  const bills = useRecords<PersonalData<'bill'>>('personal/bill', records.bill, fail);
  const income = useRecords<PersonalData<'income'>>('personal/income', records.income, fail);
  const goals = useRecords<PersonalData<'saving'>>('personal/saving', records.saving, fail);
  const { editing, button } = useEditing();
  const [month, setMonth] = useState(monthKeyOf(now));
  const [edit, setEdit] = useState<Edit | null>(null);
  const [quick, setQuick] = useState({ title: '', value: '', category: '' });

  const m = monthMoney(
    { category: cats.list, expense: spent.list, bill: bills.list, income: income.list },
    month,
  );
  const monthBills = billsOf(bills.list, month, now);
  const unpaid = monthBills.filter((b) => !b.paid);
  const saved = goals.list.reduce((s, g) => s + g.data.cents, 0);
  const isNow = month === monthKeyOf(now);

  const colors = useColors(
    [
      {
        id: 'categoria',
        label: 'Categoria',
        values: cats.list.map((c) => ({ id: c.id, label: c.data.title })),
      },
      {
        id: 'situacao',
        label: 'Situação',
        values: [
          { id: 'dentro', label: STATE.dentro, color: 'verde' },
          { id: 'perto', label: STATE.perto, color: 'ambar' },
          { id: 'passou', label: STATE.passou, color: 'coral' },
        ],
      },
      {
        id: 'tipo',
        label: 'Tipo',
        values: [
          { id: 'fixo', label: 'Fixo' },
          { id: 'variavel', label: 'Variável' },
        ],
      },
    ],
    page,
    setPage,
  );
  const tagsOf = (id: string | null) => {
    const l = m.lines.find((x) => x.id === id);
    return {
      categoria: id,
      situacao: l?.state ?? null,
      tipo: l ? (l.fixed ? 'fixo' : 'variavel') : null,
    };
  };
  const lineItem = (l: BudgetLine) => ({
    color: l.category?.data.color ?? null,
    tags: tagsOf(l.id),
  });
  const catName = (id: string | null) =>
    cats.list.find((c) => c.id === id)?.data.title ?? 'Sem categoria';

  const blank = (kind: Kind): Edit => ({
    kind,
    title: '',
    value: '',
    goal: '',
    category: '',
    day: isNow ? now : `${month}-01`,
    dueDay: '10',
    fixed: false,
    monthly: true,
    until: '',
  });

  const recordsOf = { category: cats, expense: spent, bill: bills, income, saving: goals };
  function open(kind: Kind, id: string) {
    const r = recordsOf[kind].list.find((x) => x.id === id);
    if (!r) return;
    const d = r.data as Partial<
      PersonalData<'expense'> & PersonalData<'bill'> & PersonalData<'income'>
    > & { title: string; limit?: number; goal?: number; fixed?: boolean };
    setEdit({
      ...blank(kind),
      id,
      title: d.title,
      value: fromCents(kind === 'category' ? d.limit! : d.cents!),
      goal: d.goal ? fromCents(d.goal) : '',
      category: d.category ?? '',
      day: d.day ?? now,
      dueDay: String(d.dueDay ?? 10),
      fixed: !!d.fixed,
      monthly: !!d.monthly,
      until: d.until ?? '',
    });
  }

  async function save(e: Edit): Promise<boolean | string> {
    if (!e.title.trim()) return 'Dê um nome.';
    const cents = toCents(e.value);
    if (cents === null) return 'Escreva o valor assim: 18,50';
    const title = e.title.trim();
    const until = e.until || null;
    const put = <D,>(
      rec: {
        add: (d: Partial<D>) => Promise<unknown>;
        change: (id: string, d: Partial<D>) => Promise<boolean>;
      },
      data: Partial<D>,
    ) => (e.id ? rec.change(e.id, data) : rec.add(data).then(Boolean));
    if (e.kind === 'category') return put(cats, { title, limit: cents, fixed: e.fixed });
    if (e.kind === 'expense') {
      if (!e.day) return 'Escolha o dia.';
      return put(spent, { title, cents, day: e.day, category: e.category || null });
    }
    if (e.kind === 'saving') {
      const goal = toCents(e.goal);
      if (!goal) return 'Escreva quanto quer juntar.';
      return put(goals, { title, cents, goal });
    }
    if (e.kind === 'income') {
      return put(income, {
        title,
        cents,
        monthly: e.monthly,
        until: e.monthly ? until : null,
        ...(e.id ? {} : { from: month }),
      });
    }
    const dueDay = Number(e.dueDay);
    if (!Number.isInteger(dueDay) || dueDay < 1 || dueDay > 31) return 'O dia vai de 1 a 31.';
    return put(bills, {
      title,
      cents,
      dueDay,
      category: e.category || null,
      until,
      ...(e.id ? {} : { from: month }),
    });
  }

  async function addQuick() {
    const cents = toCents(quick.value);
    if (!quick.title.trim() || !cents) {
      fail('Escreva o que foi e o valor, assim: 18,50');
      return;
    }
    const ok = await spent.add({
      title: quick.title.trim(),
      cents,
      day: isNow ? now : `${month}-01`,
      category: quick.category || null,
    });
    if (ok) {
      setQuick({ ...quick, title: '', value: '' });
      say(`Lançado: ${brl(cents)}.`);
    }
  }

  const monthSpent = spent.list
    .filter((e) => monthKeyOf(e.data.day) === month)
    .sort((a, b) => b.data.day.localeCompare(a.data.day));
  const [all, setAll] = useState(false);
  const top = [...m.lines].sort((a, b) => b.spent - a.spent)[0];
  const share = (c: number) => (m.spent ? Math.round((c / m.spent) * 100) : 0);
  const perMonth = m.income - m.limit;
  const proj = projection(saved, perMonth, month);
  const most = Math.max(...proj.map((x) => x.cents), 1);
  const newButton = (kind: Kind, label: string) => (
    <button type="button" className="wf-linkbtn" onClick={() => setEdit(blank(kind))}>
      {label}
    </button>
  );
  const painted = [
    ...cats.list.map((r) => ({ r, rec: cats })),
    ...spent.list.map((r) => ({ r, rec: spent })),
    ...bills.list.map((r) => ({ r, rec: bills })),
    ...goals.list.map((r) => ({ r, rec: goals })),
  ].filter((x) => x.r.data.color);

  return (
    <>
      <div className="wf-bar">
        <div className="wf-month__nav">
          <button
            type="button"
            aria-label="Mês anterior"
            onClick={() => setMonth(addMonthKey(month, -1))}
          >
            <IconChevronLeft className="wf-ico" />
          </button>
          <h2 aria-live="polite">{monthName(month)}</h2>
          <button
            type="button"
            aria-label="Próximo mês"
            onClick={() => setMonth(addMonthKey(month, 1))}
          >
            <IconChevronRight className="wf-ico" />
          </button>
        </div>
        <div className="wf-bar__end">
          {button}
          <button
            type="button"
            className="wf-btn wf-btn--neon wf-btn--sm"
            onClick={() => setEdit(blank('income'))}
          >
            Lançar o que entrou
          </button>
        </div>
      </div>
      <ColorBar
        colors={colors}
        painted={painted.length}
        onClear={() => painted.forEach((x) => void x.rec.change(x.r.id, { color: null }))}
      />
      <NoticeLine notice={notice} />
      <Tickets
        items={[
          {
            label: 'Entrou',
            value: brl(m.income),
            note: m.income ? 'No mês' : 'Lance o que entrou',
            color: 'verde',
          },
          {
            label: 'Saiu',
            value: brl(m.spent),
            note: m.limit
              ? `${brl(Math.abs(m.limit - m.spent))} ${m.spent > m.limit ? 'acima' : 'abaixo'} do limite`
              : 'Gastos e contas pagas',
            color: 'rosa',
          },
          {
            label: 'Sobrou até agora',
            value: brl(m.left),
            note: unpaid.length
              ? `Faltam ${brl(unpaid.reduce((s, b) => s + b.bill.data.cents, 0))} em contas`
              : 'Contas em dia',
            color: 'ambar',
          },
          {
            label: 'Guardado',
            value: brl(saved),
            note: goals.list.length === 1 ? 'Em 1 meta' : `Em ${goals.list.length} metas`,
            color: 'lavanda',
          },
        ]}
      />
      <Blocks
        editing={editing}
        prefs={page}
        setPage={setPage}
        blocks={[
          {
            id: 'orcamento',
            title: 'Orçamento por categoria',
            wide: true,
            extra: newButton('category', 'Nova categoria'),
            body: m.lines.length ? (
              <ul className="wf-lines">
                {m.lines.map((l) => {
                  const step = (by: number) =>
                    void cats.change(l.id!, { limit: Math.max(0, l.limit + by) });
                  return (
                    <Row
                      key={l.id ?? 'sem'}
                      colors={colors}
                      item={lineItem(l)}
                      name={l.title}
                      onPaint={(color) => (l.id ? void cats.change(l.id, { color }) : undefined)}
                      onOpen={l.id ? () => open('category', l.id!) : undefined}
                    >
                      <span className="wf-lines__meter">
                        <Bar
                          value={l.spent}
                          max={l.limit || l.spent}
                          color={colors.colorOf(lineItem(l))}
                          label={`${l.title}: ${brl(l.spent)} de ${brl(l.limit)}`}
                        />
                        <small className={l.state === 'passou' ? 'is-bad' : undefined}>
                          {l.id === null
                            ? 'Gastos sem categoria'
                            : l.state === 'passou'
                              ? `Passou ${brl(l.spent - l.limit)}`
                              : l.state === 'perto'
                                ? `Quase no limite, restam ${brl(l.limit - l.spent)}`
                                : `Restam ${brl(l.limit - l.spent)}`}
                        </small>
                      </span>
                      <span className="wf-lines__sum">
                        {brl(l.spent)}
                        {l.id ? (
                          <>
                            {' de '}
                            <b>{brl(l.limit)}</b>
                          </>
                        ) : null}
                      </span>
                      {l.id ? (
                        <span className="wf-lines__steps">
                          <button
                            type="button"
                            aria-label={`Diminuir o limite de ${l.title} em R$ 50`}
                            onClick={() => step(-5000)}
                          >
                            <IconMinus className="wf-ico" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Aumentar o limite de ${l.title} em R$ 50`}
                            onClick={() => step(5000)}
                          >
                            <IconPlus className="wf-ico" />
                          </button>
                        </span>
                      ) : null}
                    </Row>
                  );
                })}
              </ul>
            ) : (
              <>
                <Empty>Separe o dinheiro por categoria e veja quanto resta em cada uma.</Empty>
                <button
                  type="button"
                  className="wf-btn wf-btn--ghost wf-btn--sm"
                  disabled={cats.busy}
                  onClick={async () => {
                    for (const [title, fixed] of STARTERS) {
                      if (!(await cats.add({ title, fixed, limit: 0 }))) break;
                    }
                  }}
                >
                  Começar com seis categorias
                </button>
              </>
            ),
          },
          {
            id: 'gastos',
            title: 'Gastos',
            extra: newButton('expense', 'Com data'),
            body: (
              <>
                <form
                  className="wf-quick"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void addQuick();
                  }}
                >
                  <input
                    className="wf-input"
                    aria-label="O que foi"
                    placeholder="Padaria"
                    autoComplete="off"
                    maxLength={80}
                    value={quick.title}
                    onChange={(e) => setQuick({ ...quick, title: e.target.value })}
                  />
                  <input
                    className="wf-input wf-quick__money"
                    aria-label="Valor em reais"
                    placeholder="18,50"
                    inputMode="decimal"
                    autoComplete="off"
                    maxLength={12}
                    value={quick.value}
                    onChange={(e) => setQuick({ ...quick, value: e.target.value })}
                  />
                  <button type="submit" className="wf-quick__go" aria-label="Lançar gasto">
                    <IconPlus className="wf-ico" />
                  </button>
                </form>
                {cats.list.length ? (
                  <div className="wf-achips" role="group" aria-label="Categoria do gasto">
                    {cats.list.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        aria-pressed={quick.category === c.id}
                        onClick={() =>
                          setQuick({ ...quick, category: quick.category === c.id ? '' : c.id })
                        }
                      >
                        {c.data.title}
                      </button>
                    ))}
                  </div>
                ) : null}
                {monthSpent.length ? (
                  <ul className="wf-lines">
                    {(all ? monthSpent : monthSpent.slice(0, 6)).map((e) => (
                      <Row
                        key={e.id}
                        colors={colors}
                        item={{ color: e.data.color, tags: tagsOf(e.data.category) }}
                        name={e.data.title}
                        sub={`${catName(e.data.category)}, ${nearDay(e.data.day, now)}`}
                        onPaint={(color) => void spent.change(e.id, { color })}
                        onOpen={() => open('expense', e.id)}
                      >
                        {brl(e.data.cents)}
                      </Row>
                    ))}
                  </ul>
                ) : (
                  <Empty>Nenhum gasto lançado neste mês.</Empty>
                )}
                {monthSpent.length > 6 ? (
                  <button type="button" className="wf-linkbtn" onClick={() => setAll(!all)}>
                    {all ? 'Mostrar menos' : `Ver os ${monthSpent.length} do mês`}
                  </button>
                ) : null}
              </>
            ),
          },
          {
            id: 'contas',
            title: 'Contas do mês',
            extra: newButton('bill', 'Nova conta'),
            body: monthBills.length ? (
              <ul className="wf-lines">
                {monthBills.map((b) => (
                  <Row
                    key={b.bill.id}
                    colors={colors}
                    item={{ color: b.bill.data.color, tags: tagsOf(b.bill.data.category) }}
                    name={b.bill.data.title}
                    sub={
                      b.paid
                        ? 'Paga'
                        : b.late
                          ? `Venceu ${nearDay(b.due, now)}`
                          : `Vence ${nearDay(b.due, now)}`
                    }
                    done={b.paid}
                    onTick={() =>
                      void bills.change(b.bill.id, {
                        paid: b.paid
                          ? b.bill.data.paid.filter((x) => x !== month)
                          : [...b.bill.data.paid, month],
                      })
                    }
                    onPaint={(color) => void bills.change(b.bill.id, { color })}
                    onOpen={() => open('bill', b.bill.id)}
                  >
                    {brl(b.bill.data.cents)}
                  </Row>
                ))}
              </ul>
            ) : (
              <Empty>Aluguel, luz, internet: cadastre uma vez e marque quando pagar.</Empty>
            ),
          },
          {
            id: 'onde',
            title: 'Para onde foi',
            body:
              top && m.spent ? (
                <>
                  <p>
                    {top.title} levou {share(top.spent)}% do que saiu.
                  </p>
                  <ul className="wf-share">
                    {[...m.lines]
                      .filter((l) => l.spent)
                      .sort((a, b) => b.spent - a.spent)
                      .map((l) => (
                        <li key={l.id ?? 'sem'}>
                          <span>{l.title}</span>
                          <Bar
                            value={l.spent}
                            max={top.spent}
                            color={colors.colorOf(lineItem(l))}
                            label={`${l.title}: ${share(l.spent)}% do que saiu`}
                          />
                          <span>{share(l.spent)}%</span>
                          <b>{brl(l.spent)}</b>
                        </li>
                      ))}
                  </ul>
                </>
              ) : (
                <Empty>Aparece quando houver gastos ou contas pagas no mês.</Empty>
              ),
          },
          {
            id: 'metas',
            title: 'Guardar para',
            extra: newButton('saving', 'Nova meta'),
            body: goals.list.length ? (
              <ul className="wf-goals">
                {goals.list.map((g) => (
                  <li key={g.id}>
                    <ul className="wf-lines">
                      <Row
                        colors={colors}
                        item={{ color: g.data.color, tags: {} }}
                        name={g.data.title}
                        onPaint={(color) => void goals.change(g.id, { color })}
                        onOpen={() => open('saving', g.id)}
                      >
                        {brl(g.data.cents)} de {brl(g.data.goal)}
                      </Row>
                    </ul>
                    <Bar
                      value={g.data.cents}
                      max={g.data.goal}
                      color={g.data.color ?? 'lavanda'}
                      label={`${g.data.title}: ${brl(g.data.cents)} de ${brl(g.data.goal)}`}
                    />
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>Reserva, viagem, computador: diga quanto quer juntar.</Empty>
            ),
          },
          {
            id: 'projecao',
            title: 'Se você seguir o orçamento',
            wide: true,
            body:
              m.income && m.limit ? (
                <>
                  <p>
                    {perMonth >= 0 ? 'Sobram' : 'Faltam'} <b>{brl(Math.abs(perMonth))}</b> por mês.
                    Mude um limite e veja o que acontece com o guardado.
                  </p>
                  <Projection proj={proj} most={most} />
                </>
              ) : (
                <Empty>Lance o que entrou e os limites para ver os próximos seis meses.</Empty>
              ),
          },
          {
            id: 'entrou',
            title: 'O que entrou',
            extra: newButton('income', 'Lançar'),
            body: (() => {
              const list = income.list.filter((i) =>
                i.data.monthly
                  ? i.data.from <= month && (!i.data.until || month <= i.data.until)
                  : i.data.from === month,
              );
              return list.length ? (
                <ul className="wf-lines">
                  {list.map((i) => (
                    <li key={i.id}>
                      <button
                        type="button"
                        className="wf-lines__name"
                        onClick={() => open('income', i.id)}
                      >
                        {i.data.title}
                        <small>{i.data.monthly ? 'Todo mês' : 'Só neste mês'}</small>
                      </button>
                      {brl(i.data.cents)}
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty>Nada lançado neste mês.</Empty>
              );
            })(),
          },
        ]}
      />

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
              maxLength={edit.kind === 'category' ? 40 : 80}
              value={edit.title}
              onChange={(e) => setEdit({ ...edit, title: e.target.value })}
            />
          </F>
          <F
            label={
              edit.kind === 'category'
                ? 'Limite por mês (R$)'
                : edit.kind === 'saving'
                  ? 'Já guardado (R$)'
                  : 'Valor (R$)'
            }
          >
            <input
              className="wf-input"
              inputMode="decimal"
              placeholder="0,00"
              maxLength={14}
              value={edit.value}
              onChange={(e) => setEdit({ ...edit, value: e.target.value })}
            />
          </F>
          {edit.kind === 'saving' ? (
            <F label="Quer juntar (R$)">
              <input
                className="wf-input"
                inputMode="decimal"
                maxLength={14}
                value={edit.goal}
                onChange={(e) => setEdit({ ...edit, goal: e.target.value })}
              />
            </F>
          ) : null}
          {edit.kind === 'expense' ? (
            <F label="Dia">
              <input
                className="wf-input"
                type="date"
                value={edit.day}
                onChange={(e) => setEdit({ ...edit, day: e.target.value })}
              />
            </F>
          ) : null}
          {edit.kind === 'bill' ? (
            <F label="Vence no dia">
              <input
                className="wf-input"
                inputMode="numeric"
                maxLength={2}
                value={edit.dueDay}
                onChange={(e) => setEdit({ ...edit, dueDay: e.target.value })}
              />
            </F>
          ) : null}
          {edit.kind === 'expense' || edit.kind === 'bill' ? (
            <F label="Categoria">
              <select
                className="wf-input"
                value={edit.category}
                onChange={(e) => setEdit({ ...edit, category: e.target.value })}
              >
                <option value="">Sem categoria</option>
                {cats.list.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.data.title}
                  </option>
                ))}
              </select>
            </F>
          ) : null}
          {edit.kind === 'category' ? (
            <label className="wf-f--check">
              <input
                type="checkbox"
                checked={edit.fixed}
                onChange={(e) => setEdit({ ...edit, fixed: e.target.checked })}
              />
              Gasto fixo, igual todo mês
            </label>
          ) : null}
          {edit.kind === 'income' ? (
            <label className="wf-f--check">
              <input
                type="checkbox"
                checked={edit.monthly}
                onChange={(e) => setEdit({ ...edit, monthly: e.target.checked })}
              />
              Entra todo mês
            </label>
          ) : null}
          {edit.kind === 'bill' || (edit.kind === 'income' && edit.monthly) ? (
            <F label="Último mês (opcional)">
              <input
                className="wf-input"
                type="month"
                value={edit.until}
                onChange={(e) => setEdit({ ...edit, until: e.target.value })}
              />
            </F>
          ) : null}
        </EditDialog>
      ) : null}
    </>
  );
}

/** Seven columns, drawn in SVG (sizes are attributes: the CSP refuses inline styles). */
function Projection({ proj, most }: { proj: { month: string; cents: number }[]; most: number }) {
  const label = (c: number) =>
    Math.abs(c) >= 1_000_00
      ? `${c < 0 ? '-' : ''}${(Math.abs(c) / 100_000).toFixed(1).replace('.', ',')} mil`
      : brl(c);
  return (
    <svg
      className="wf-proj"
      viewBox="0 0 560 176"
      role="img"
      aria-label={proj.map((p) => `${monthShort(p.month)}: ${brl(p.cents)}`).join('; ')}
    >
      {proj.map((p, i) => {
        const h = Math.max(3, (Math.max(p.cents, 0) / most) * 116);
        const x = 40 + i * 80;
        return (
          <g key={p.month}>
            <rect
              x={x - 13}
              y={146 - h}
              width="26"
              height={h}
              rx="4"
              className={i ? 'wf-proj__bar' : 'wf-proj__bar is-now'}
            />
            <text x={x} y={138 - h} textAnchor="middle">
              {label(p.cents)}
            </text>
            <text x={x} y="168" textAnchor="middle" className="wf-proj__month">
              {i ? monthShort(p.month) : 'agora'}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
