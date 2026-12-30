/** "Vida pessoal" (2026-12-24): the dates, the money, the habits and the quick note. */
import { describe, expect, it } from 'vitest';
import { itemColor, nextColor, ruleColor, type ColorDimension } from '@/lib/panel/colors';
import { addMonths, dayInMonth, monthGrid, nearDay, today, weekOf } from '@/lib/panel/days';
import {
  billsOf,
  byDue,
  dueDays,
  howLong,
  monthMoney,
  nextDate,
  occurrences,
  projection,
  readQuick,
  taskGroup,
  toggleDay,
  upcomingBills,
} from '@/lib/personal/logic';
import {
  PERSONAL_SCHEMAS,
  type PersonalInput,
  type PersonalKind,
  type PersonalRecordView,
  type Repeat,
} from '@/lib/personal/schema';

const NOW = '2026-12-23'; // a Wednesday
let n = 0;
function rec<K extends PersonalKind>(kind: K, input: PersonalInput<K>, id = `r${++n}`) {
  return {
    id,
    version: 1,
    data: PERSONAL_SCHEMAS[kind].parse(input),
  } as unknown as PersonalRecordView<K>;
}

describe('days', () => {
  it('today is São Paulo’s, not UTC’s', () => {
    expect(today(new Date('2026-12-24T02:30:00Z'))).toBe('2026-12-23');
  });
  it('months keep the day, or take the last one', () => {
    expect(addMonths('2027-01-31', 1)).toBe('2027-02-28');
    expect(addMonths('2026-12-15', -12)).toBe('2025-12-15');
    expect(dayInMonth('2026-11', 31)).toBe('2026-11-30');
  });
  it('weeks start on Monday, or on Sunday when asked; grids are whole weeks', () => {
    expect(weekOf(NOW)[0]).toBe('2026-12-21');
    expect(weekOf(NOW, true)[0]).toBe('2026-12-20');
    expect(weekOf('2026-12-27')[6]).toBe('2026-12-27');
    expect(monthGrid(NOW)).toHaveLength(35);
    expect(monthGrid(NOW, true).at(0)).toBe('2026-11-29');
  });
  it('says near days by name', () => {
    expect(
      ['2026-12-22', NOW, '2026-12-24', '2026-12-28', '2027-01-05'].map((d) => nearDay(d, NOW)),
    ).toEqual(['ontem', 'hoje', 'amanhã', 'segunda-feira, 28/12', '05/01']);
  });
});

describe('appointments that repeat', () => {
  const on = (repeat: Repeat, day: string, until?: string) =>
    occurrences(
      [rec('event', { title: 'x', day, area: 'casa', repeat, until: until ?? null })],
      '2027-01-01',
      '2027-03-31',
    ).map((e) => e.on);
  it('weekly from the past, on the same weekday, until its last day', () => {
    expect(on('semana', '2026-12-23', '2027-01-20')).toEqual([
      '2027-01-06',
      '2027-01-13',
      '2027-01-20',
    ]);
  });
  it('every day, from the first (or the page’s) to the last one chosen, both counted', () => {
    expect(on('dia', '2027-01-04', '2027-01-07')).toEqual([
      '2027-01-04',
      '2027-01-05',
      '2027-01-06',
      '2027-01-07',
    ]);
    expect(on('dia', '2026-12-30', '2027-01-02')).toEqual(['2027-01-01', '2027-01-02']);
    expect(on('dia', '2026-12-30')).toHaveLength(90);
  });
  it('monthly on the 31st: the last day of a short month, then the 31st again', () => {
    expect(on('mes', '2026-10-31')).toEqual(['2027-01-31', '2027-02-28', '2027-03-31']);
  });
  it('yearly, once, and never before it starts', () => {
    expect(on('ano', '2020-02-10')).toEqual(['2027-02-10']);
    expect(on('nunca', '2026-12-31')).toEqual([]);
    expect(on('semana', '2027-04-07')).toEqual([]);
  });
  it('refuses an end before the start, a day that does not exist, and unknown fields', () => {
    const ok = { title: 'x', day: NOW, area: 'casa' };
    const bad = (x: object) => PERSONAL_SCHEMAS.event.safeParse({ ...ok, ...x }).success;
    expect(bad({ start: '10:00', end: '09:00' })).toBe(false);
    expect(bad({ end: '09:00' })).toBe(false);
    expect(bad({ day: '2027-02-30' })).toBe(false);
    expect(bad({ userId: 'someone' })).toBe(false);
    expect(bad({ title: ' \u202e ' })).toBe(false);
    expect(bad({})).toBe(true);
  });
});

describe('money', () => {
  const casa = rec('category', { title: 'Moradia', limit: 145_000, fixed: true }, 'casa');
  const comida = rec('category', { title: 'Comida', limit: 90_000 }, 'comida');
  const rent = rec('bill', {
    title: 'Aluguel',
    cents: 115_000,
    dueDay: 5,
    category: 'casa',
    from: '2026-10',
    paid: ['2026-11', '2026-12'],
  });
  const light = rec('bill', { title: 'Luz', cents: 18_000, dueDay: 28, from: '2026-12' });
  const old = rec('bill', {
    title: 'Curso',
    cents: 9_000,
    dueDay: 1,
    from: '2026-01',
    until: '2026-11',
  });
  const data = {
    category: [casa, comida],
    bill: [rent, light, old],
    expense: [
      rec('expense', { title: 'Mercado', cents: 82_000, day: '2026-12-10', category: 'comida' }),
      rec('expense', { title: 'Presente', cents: 5_000, day: '2026-12-11', category: 'apagada' }),
      rec('expense', { title: 'Mercado', cents: 50_000, day: '2026-11-30', category: 'comida' }),
    ],
    income: [
      rec('income', { title: 'Salário', cents: 400_000, from: '2026-01', monthly: true }),
      rec('income', { title: 'Bico', cents: 20_000, from: '2026-12' }),
    ],
  };
  it('a month adds its expenses and the bills already paid, by category', () => {
    const m = monthMoney(data, '2026-12');
    expect(m).toMatchObject({ income: 420_000, spent: 202_000, limit: 235_000, left: 218_000 });
    expect(m.lines.map((l) => [l.title, l.spent, l.state])).toEqual([
      ['Moradia', 115_000, 'dentro'],
      ['Comida', 82_000, 'perto'],
      ['Sem categoria', 5_000, 'dentro'],
    ]);
    // the one-off income is only in its month; the unpaid bill isn't money spent
    expect(monthMoney(data, '2027-01')).toMatchObject({ income: 400_000, spent: 0 });
  });
  it('bills of a month, and the ones still to pay across the turn of the month', () => {
    expect(
      billsOf(data.bill, '2026-12', NOW).map((b) => [b.bill.data.title, b.due, b.paid]),
    ).toEqual([
      ['Aluguel', '2026-12-05', true],
      ['Luz', '2026-12-28', false],
    ]);
    expect(upcomingBills(data.bill, NOW, 15).map((b) => [b.bill.data.title, b.due])).toEqual([
      ['Luz', '2026-12-28'],
      ['Aluguel', '2027-01-05'],
    ]);
    expect(billsOf(data.bill, '2026-12', '2026-12-30')[1]!.late).toBe(true);
  });
  it('the projection is a straight line, across the year', () => {
    const p = projection(600_000, 75_000, '2026-12', 2);
    expect(p).toEqual([
      { month: '2026-12', cents: 600_000 },
      { month: '2027-01', cents: 675_000 },
      { month: '2027-02', cents: 750_000 },
    ]);
  });
});

describe('tasks, habits and dates', () => {
  it('a late task is for today; the week ends on Sunday', () => {
    const g = (due: string | null) =>
      taskGroup(PERSONAL_SCHEMAS.task.parse({ title: 'x', area: 'casa', due }), NOW);
    expect(['2026-12-20', NOW, '2026-12-27', '2026-12-28', null].map(g)).toEqual([
      'hoje',
      'hoje',
      'semana',
      'depois',
      'depois',
    ]);
  });
  it('a habit’s day goes on and off', () => {
    expect(toggleDay(['2026-12-22'], '2026-12-21')).toEqual(['2026-12-21', '2026-12-22']);
    expect(toggleDay(['2026-12-22'], '2026-12-22')).toEqual([]);
  });
  it('a yearly date always has a next one; a past one doesn’t', () => {
    const d = (day: string, yearly: boolean) =>
      nextDate(PERSONAL_SCHEMAS.date.parse({ title: 'x', day, area: 'casa', yearly }), NOW);
    expect(d('2020-01-04', true)).toBe('2027-01-04');
    expect(d('2020-12-23', true)).toBe('2026-12-23');
    expect(d('2026-12-01', false)).toBeNull();
    expect([howLong(NOW, NOW), howLong(NOW, '2027-01-04'), howLong(NOW, '2029-08-01')]).toEqual([
      'hoje',
      '12 dias',
      '2 anos',
    ]);
  });
});

describe('Anotar rápido', () => {
  it.each([
    ['Padaria R$ 18,50', { kind: 'expense', title: 'Padaria', cents: 1850 }],
    ['Mercado 82,00', { kind: 'expense', title: 'Mercado', cents: 8200 }],
    [
      'Dentista quinta 14h',
      { kind: 'event', title: 'Dentista', day: '2026-12-24', start: '14:00' },
    ],
    ['Reunião 5/1 às 9:30', { kind: 'event', title: 'Reunião', day: '2027-01-05', start: '09:30' }],
    ['Comprar presente até sexta', { kind: 'task', title: 'Comprar presente', due: '2026-12-25' }],
    ['Pagar conta amanhã', { kind: 'task', title: 'Pagar conta', due: '2026-12-24' }],
    ['Ler 3 livros', { kind: 'task', title: 'Ler 3 livros', due: null }],
    ['Treino quarta', { kind: 'task', title: 'Treino', due: '2026-12-30' }],
  ])('%s', (text, want) => expect(readQuick(text, NOW)).toEqual(want));
  it('nothing typed is nothing', () => expect(readQuick('  ', NOW)).toBeNull());
});

describe('colors', () => {
  const dims: ColorDimension[] = [
    {
      id: 'area',
      label: 'Área',
      values: [
        { id: 'casa', label: 'Casa', color: 'azul' },
        { id: 'saude', label: 'Saúde', color: 'rosa' },
      ],
    },
    { id: 'prazo', label: 'Prazo', values: [{ id: 'hoje', label: 'Hoje' }] },
  ];
  it('by hand wins, then the chosen rule, then the value’s own', () => {
    const tags = { area: 'casa', prazo: 'hoje' };
    expect(itemColor(dims, {}, { tags })).toBe('azul');
    expect(itemColor(dims, { rules: { 'area|casa': 'lima' } }, { tags })).toBe('lima');
    expect(itemColor(dims, { by: 'prazo' }, { tags })).toBe('lavanda');
    expect(itemColor(dims, { by: 'prazo' }, { tags, color: 'coral' })).toBe('coral');
    expect(itemColor(dims, { by: 'sumiu' }, { tags })).toBe('azul');
    expect(ruleColor(dims[0]!, 'apagada', {})).toBe('claro');
    expect(nextColor('lima')).toBe('lavanda');
  });
});

describe('tasks by the calendar', () => {
  const list = [
    rec('task', { title: 'sem data', area: 'casa' }, 'a'),
    rec('task', { title: 'fevereiro', area: 'casa', due: '2027-02-10' }, 'b'),
    rec('task', { title: 'janeiro', area: 'casa', due: '2027-01-08' }, 'c'),
    rec('task', { title: 'janeiro também', area: 'casa', due: '2027-01-08' }, 'd'),
  ];
  it('the closest day first, whenever each was written; without a day last', () => {
    expect(byDue(list).map((t) => t.id)).toEqual(['c', 'd', 'b', 'a']);
    expect(list[0]!.id).toBe('a');
  });
  it('one part for each day', () => {
    expect(dueDays(list).map((g) => [g.day, g.list.length])).toEqual([
      ['2027-01-08', 2],
      ['2027-02-10', 1],
      [null, 1],
    ]);
  });
});

describe('notes', () => {
  it('a note is text; a list has items; both may start empty', () => {
    const ok = (x: object) => PERSONAL_SCHEMAS.note.safeParse({ place: 'posts', ...x }).success;
    expect(ok({})).toBe(true);
    expect(ok({ items: [] })).toBe(true);
    expect(ok({ items: [{ text: '', done: false }] })).toBe(false);
    expect(ok({ text: 'x'.repeat(4001) })).toBe(false);
    expect(ok({ place: 'outro' })).toBe(false);
  });
});
