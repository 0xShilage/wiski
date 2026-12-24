/** Agenda › Mês (2026-12-24): the calendar's days and what falls on them. Client-safe, pure. */

export type MonthEventKind = 'live' | 'folga' | 'prazo' | 'estreia' | 'post';
export type MonthEvent = {
  key: string;
  kind: MonthEventKind;
  /** YYYY-MM-DD, a São Paulo calendar day */
  day: string;
  /** "20:00", for a live or a post */
  time?: string;
  title: string;
  href: string;
};

export type Month = { year: number; month: number };
export type MonthDay = { day: string; number: number; inMonth: boolean };

const pad = (n: number) => String(n).padStart(2, '0');
const dayFmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Sao_Paulo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** The São Paulo calendar day of an instant, as YYYY-MM-DD. */
export function dayOf(at: Date): string {
  return dayFmt.format(at);
}

/** "2026-12" → December 2026; anything else (or a year far away) → null. */
export function parseMonth(value: unknown): Month | null {
  const m = typeof value === 'string' ? /^(\d{4})-(0[1-9]|1[0-2])$/.exec(value) : null;
  if (!m) return null;
  const year = Number(m[1]);
  return year >= 2026 && year <= 2100 ? { year, month: Number(m[2]) } : null;
}

export function monthOf(day: string): Month {
  return { year: Number(day.slice(0, 4)), month: Number(day.slice(5, 7)) };
}

export function monthKey({ year, month }: Month): string {
  return `${year}-${pad(month)}`;
}

export function shiftMonth({ year, month }: Month, by: number): Month {
  const n = year * 12 + (month - 1) + by;
  return { year: Math.floor(n / 12), month: (n % 12) + 1 };
}

/** "dezembro de 2026" */
export function monthLabel({ year, month }: Month): string {
  return new Intl.DateTimeFormat('pt-BR', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, 1)));
}

/** Whole weeks, Monday first, covering the month. */
export function monthDays({ year, month }: Month): MonthDay[] {
  const first = new Date(Date.UTC(year, month - 1, 1));
  const lead = (first.getUTCDay() + 6) % 7;
  const length = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const cells = Math.ceil((lead + length) / 7) * 7;
  return Array.from({ length: cells }, (_, i) => {
    const d = new Date(Date.UTC(year, month - 1, 1 - lead + i));
    return {
      day: d.toISOString().slice(0, 10),
      number: d.getUTCDate(),
      inMonth: d.getUTCMonth() === month - 1,
    };
  });
}

/** Every calendar day from `start` to `end`, both included, cut to the window shown. */
export function daysBetween(start: string, end: string, from: string, to: string): string[] {
  const out: string[] = [];
  const last = end < to ? end : to;
  for (
    let t = Date.parse(`${start > from ? start : from}T00:00:00Z`);
    t <= Date.parse(`${last}T00:00:00Z`);
    t += 86_400_000
  ) {
    out.push(new Date(t).toISOString().slice(0, 10));
  }
  return out;
}
