/** The sums and lists behind "Vida pessoal" (2026-12-24). Pure and client-safe. */
import {
  addDays,
  addMonthKey,
  addMonths,
  dayInMonth,
  diffDays,
  monthKeyOf,
  weekOf,
} from '@/lib/panel/days';
import type { PersonalData, PersonalRecordView } from './schema';

// ── appointments ──

export type EventView = PersonalRecordView<'event'> & { on: string };

/** Every time an appointment happens between two days, repeats included. */
export function occurrences(
  events: PersonalRecordView<'event'>[],
  from: string,
  to: string,
): EventView[] {
  const out: EventView[] = [];
  for (const e of events) {
    const { day, repeat, until } = e.data;
    const last = until && until < to ? until : to;
    if (day > last) continue;
    if (repeat === 'nunca') {
      if (day >= from) out.push({ ...e, on: day });
      continue;
    }
    if (repeat === 'dia') {
      for (let d = day > from ? day : from; d <= last; d = addDays(d, 1)) out.push({ ...e, on: d });
      continue;
    }
    if (repeat === 'semana') {
      const skip = day >= from ? 0 : Math.ceil(diffDays(day, from) / 7);
      for (let d = addDays(day, skip * 7); d <= last; d = addDays(d, 7)) out.push({ ...e, on: d });
      continue;
    }
    // counted from the first day, so the 31st comes back after a short month
    const step = repeat === 'mes' ? 1 : 12;
    for (let i = 0; i < 1300; i += step) {
      const d = addMonths(day, i);
      if (d > last) break;
      if (d >= from) out.push({ ...e, on: d });
    }
  }
  return out.sort(
    (a, b) => a.on.localeCompare(b.on) || (a.data.start ?? '').localeCompare(b.data.start ?? ''),
  );
}

// ── tasks ──

export type TaskGroup = 'hoje' | 'semana' | 'depois';
/** Late and due today · due by Sunday · later or without a date. */
export function taskGroup(t: PersonalData<'task'>, now: string): TaskGroup {
  if (!t.due) return 'depois';
  if (t.due <= now) return 'hoje';
  return t.due <= weekOf(now)[6]! ? 'semana' : 'depois';
}
/** By the calendar: the closest day first, the ones without a day last (as created). */
export const byDue = <T extends { data: { due: string | null } }>(list: T[]): T[] =>
  [...list].sort((a, b) => (a.data.due ?? '9999').localeCompare(b.data.due ?? '9999'));
/** The same, one part for each day. */
export function dueDays<T extends { data: { due: string | null } }>(list: T[]) {
  const out: { day: string | null; list: T[] }[] = [];
  for (const t of byDue(list)) {
    const last = out.at(-1);
    if (last && last.day === t.data.due) last.list.push(t);
    else out.push({ day: t.data.due, list: [t] });
  }
  return out;
}
/** On the lists: open, or ticked off today. */
export const taskShown = (t: PersonalData<'task'>, now: string) => !t.done || t.done === now;

// ── money ──

const active = (x: { from: string; until?: string | null; monthly?: boolean }, m: string) =>
  x.monthly === false ? x.from === m : x.from <= m && (!x.until || m <= x.until);

export type BillInMonth = {
  bill: PersonalRecordView<'bill'>;
  due: string;
  paid: boolean;
  late: boolean;
};
export function billsOf(
  bills: PersonalRecordView<'bill'>[],
  month: string,
  now: string,
): BillInMonth[] {
  return bills
    .filter((b) => active(b.data, month))
    .map((bill) => {
      const due = dayInMonth(month, bill.data.dueDay);
      const paid = bill.data.paid.includes(month);
      return { bill, due, paid, late: !paid && due < now };
    })
    .sort((a, b) => a.due.localeCompare(b.due));
}

/** Bills not paid yet, late ones first, up to `days` ahead (this month and the next). */
export function upcomingBills(
  bills: PersonalRecordView<'bill'>[],
  now: string,
  days: number,
): BillInMonth[] {
  const m = monthKeyOf(now);
  return [...billsOf(bills, m, now), ...billsOf(bills, addMonthKey(m, 1), now)].filter(
    (b) => !b.paid && b.due <= addDays(now, days),
  );
}

export type BudgetState = 'dentro' | 'perto' | 'passou';
export type BudgetLine = {
  id: string | null;
  title: string;
  limit: number;
  spent: number;
  fixed: boolean;
  state: BudgetState;
  category: PersonalRecordView<'category'> | null;
};
export type MonthMoney = {
  income: number;
  spent: number;
  limit: number;
  left: number;
  lines: BudgetLine[];
};

/** A month: what came in, what went out (expenses and the bills already paid), by category. */
export function monthMoney(
  d: {
    category: PersonalRecordView<'category'>[];
    expense: PersonalRecordView<'expense'>[];
    bill: PersonalRecordView<'bill'>[];
    income: PersonalRecordView<'income'>[];
  },
  month: string,
): MonthMoney {
  const by = new Map<string | null, number>();
  const known = new Set(d.category.map((c) => c.id));
  const add = (category: string | null, cents: number) => {
    const k = category && known.has(category) ? category : null;
    by.set(k, (by.get(k) ?? 0) + cents);
  };
  for (const e of d.expense) {
    if (monthKeyOf(e.data.day) === month) add(e.data.category, e.data.cents);
  }
  for (const b of d.bill) {
    if (active(b.data, month) && b.data.paid.includes(month)) add(b.data.category, b.data.cents);
  }
  const state = (spent: number, limit: number): BudgetState =>
    spent > limit ? 'passou' : limit > 0 && spent >= limit * 0.9 ? 'perto' : 'dentro';
  const lines: BudgetLine[] = d.category.map((category) => {
    const spent = by.get(category.id) ?? 0;
    const { title, limit, fixed } = category.data;
    return { id: category.id, title, limit, spent, fixed, state: state(spent, limit), category };
  });
  const loose = by.get(null) ?? 0;
  if (loose) {
    lines.push({
      id: null,
      title: 'Sem categoria',
      limit: 0,
      spent: loose,
      fixed: false,
      state: 'dentro',
      category: null,
    });
  }
  const income = d.income
    .filter((i) => active(i.data, month))
    .reduce((s, i) => s + i.data.cents, 0);
  const spent = lines.reduce((s, l) => s + l.spent, 0);
  return {
    income,
    spent,
    limit: lines.reduce((s, l) => s + l.limit, 0),
    left: income - spent,
    lines,
  };
}

/** What is put away, month by month, if the budget is kept: `months` ahead of what there is now. */
export function projection(saved: number, perMonth: number, month: string, months = 6) {
  return Array.from({ length: months + 1 }, (_, i) => ({
    month: addMonthKey(month, i),
    cents: saved + perMonth * i,
  }));
}

// ── habits ──

export function habitWeek(h: PersonalData<'habit'>, now: string) {
  const week = weekOf(now);
  const done = new Set(h.days);
  return {
    week,
    done: week.map((d) => done.has(d)),
    count: week.filter((d) => done.has(d)).length,
  };
}
export function toggleDay(days: string[], day: string): string[] {
  const next = days.includes(day) ? days.filter((d) => d !== day) : [...days, day];
  return next.sort().slice(-800);
}

// ── dates to remember, documents ──

/** The next time a date comes (a yearly one always has a next; one gone is null). */
export function nextDate(d: PersonalData<'date'>, now: string): string | null {
  if (!d.yearly) return d.day >= now ? d.day : null;
  const thisYear = addMonths(d.day, (Number(now.slice(0, 4)) - Number(d.day.slice(0, 4))) * 12);
  return thisYear >= now ? thisYear : addMonths(thisYear, 12);
}

/** "12 dias", "3 meses", "2 anos" */
export function howLong(from: string, to: string): string {
  const n = diffDays(from, to);
  if (n < 0) return 'passou';
  if (n === 0) return 'hoje';
  if (n < 180) return n === 1 ? '1 dia' : `${n} dias`;
  if (n < 700) return `${Math.round(n / 30.4)} meses`;
  return `${Math.floor(n / 365)} anos`;
}

// ── "Anotar rápido": one line becomes a task, an appointment, an expense or a purchase ──

export type Quick =
  | { kind: 'expense'; title: string; cents: number }
  | { kind: 'event'; title: string; day: string; start: string }
  | { kind: 'task'; title: string; due: string | null };

const WEEK = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'];
const flat = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Reads "Padaria 18,50", "Dentista quinta 14h", "Comprar presente até sexta". */
export function readQuick(text: string, now: string): Quick | null {
  const raw = text.trim().replace(/\s+/g, ' ').slice(0, 160);
  if (!raw) return null;

  // money: "R$ 18,50" anywhere, or a number with cents at the end
  const money = /(?:^|\s)r\$\s?(\d{1,6}(?:[.,]\d{1,2})?)(?=\s|$)|\s(\d{1,6},\d{2})$/i.exec(raw);
  if (money) {
    const cents = Math.round(Number((money[1] ?? money[2]!).replace(',', '.')) * 100);
    const title = raw.replace(money[0], ' ').replace(/\s+/g, ' ').trim();
    if (cents > 0 && title) return { kind: 'expense', title, cents };
  }

  let rest = raw;
  const cut = (re: RegExp) => {
    const m = re.exec(flat(rest));
    if (!m) return null;
    // flat() keeps the length of every letter used here, so the positions match
    if (flat(rest).length === rest.length) {
      rest = `${rest.slice(0, m.index)} ${rest.slice(m.index + m[0].length)}`
        .replace(/\s+/g, ' ')
        .trim();
    }
    return m;
  };
  let day: string | null = null;
  const lead = '(?:^|\\s)(?:ate |no |na |dia |em )*';
  const date = cut(new RegExp(`${lead}(\\d{1,2})/(\\d{1,2})(?=\\s|$)`));
  if (date) {
    const y = Number(now.slice(0, 4));
    const mk = (year: number) =>
      `${year}-${date[2]!.padStart(2, '0')}-${date[1]!.padStart(2, '0')}`;
    const valid = (d: string) =>
      Number.isFinite(Date.parse(`${d}T00:00:00Z`)) && addDays(d, 0) === d ? d : null;
    day = valid(mk(y));
    if (day && day < now) day = valid(mk(y + 1));
  } else if (cut(new RegExp(`${lead}depois de amanha(?=\\s|$)`))) day = addDays(now, 2);
  else if (cut(new RegExp(`${lead}amanha(?=\\s|$)`))) day = addDays(now, 1);
  else if (cut(new RegExp(`${lead}hoje(?=\\s|$)`))) day = now;
  else {
    const w = cut(new RegExp(`${lead}(${WEEK.join('|')})(?:-feira)?(?=\\s|$)`));
    if (w) {
      const ahead = (WEEK.indexOf(w[1]!) - new Date(`${now}T00:00:00Z`).getUTCDay() + 7) % 7;
      day = addDays(now, ahead || 7);
    }
  }
  const time = cut(/(?:^|\s)(?:as )?([01]?\d|2[0-3])(?:h([0-5]\d)?|:([0-5]\d))(?=\s|$)/);
  const title = rest || raw;
  if (time) {
    const start = `${time[1]!.padStart(2, '0')}:${time[2] ?? time[3] ?? '00'}`;
    return { kind: 'event', title, day: day ?? now, start };
  }
  return { kind: 'task', title, due: day };
}
