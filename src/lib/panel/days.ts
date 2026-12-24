/** Calendar days as YYYY-MM-DD strings (São Paulo), for the panel (2026-12-24). Client-safe. */
const DAY = 86_400_000;
const at = (d: string) => new Date(`${d}T00:00:00Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);

const spDay = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Sao_Paulo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const spTime = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  hour: '2-digit',
  minute: '2-digit',
});
/** Today in São Paulo. */
export const today = (now = new Date()) => spDay.format(now);
/** The time in São Paulo, "20:05". */
export const timeNow = (now = new Date()) => spTime.format(now);

export const addDays = (d: string, n: number) => iso(new Date(at(d).getTime() + n * DAY));
export const diffDays = (a: string, b: string) =>
  Math.round((at(b).getTime() - at(a).getTime()) / DAY);
/** 0 = Sunday */
export const weekday = (d: string) => at(d).getUTCDay();
export const isWeekend = (d: string) => weekday(d) % 6 === 0;
export const monthKeyOf = (d: string) => d.slice(0, 7);

/** Months away, on the same day or the month's last ("31 de janeiro" + 1 = 28 de fevereiro). */
export function addMonths(d: string, n: number): string {
  const [y, m, day] = [Number(d.slice(0, 4)), Number(d.slice(5, 7)), Number(d.slice(8))];
  const first = new Date(Date.UTC(y, m - 1 + n, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  return iso(new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), Math.min(day, last))));
}
export const addMonthKey = (m: string, n: number) => addMonths(`${m}-01`, n).slice(0, 7);
/** The day of a month a monthly thing falls on (the 31st in a 30-day month is the 30th). */
export function dayInMonth(m: string, n: number): string {
  const last = Number(addDays(`${addMonthKey(m, 1)}-01`, -1).slice(8));
  return `${m}-${String(Math.min(n, last)).padStart(2, '0')}`;
}

/** The seven days of the week a day is in. */
export function weekOf(d: string, sunday = false): string[] {
  const back = sunday ? weekday(d) : (weekday(d) + 6) % 7;
  return Array.from({ length: 7 }, (_, i) => addDays(d, i - back));
}

/** Whole weeks covering the month a day is in. */
export function monthGrid(d: string, sunday = false): string[] {
  const m = monthKeyOf(d);
  const end = addDays(`${addMonthKey(m, 1)}-01`, -1);
  const out: string[] = [];
  let day = weekOf(`${m}-01`, sunday)[0]!;
  while (day <= end || out.length % 7) {
    out.push(day);
    day = addDays(day, 1);
  }
  return out;
}

const fmt = (o: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('pt-BR', { ...o, timeZone: 'UTC' });
const F = {
  short: fmt({ day: 'numeric', month: 'numeric' }),
  long: fmt({ weekday: 'long', day: 'numeric', month: 'long' }),
  dayMonth: fmt({ day: 'numeric', month: 'long' }),
  full: fmt({ day: 'numeric', month: 'long', year: 'numeric' }),
  month: fmt({ month: 'long', year: 'numeric' }),
  monthShort: fmt({ month: 'short' }),
  week: fmt({ weekday: 'long' }),
};
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const shortDay = (d: string) => F.short.format(at(d));
export const longDay = (d: string) => F.long.format(at(d));
export const dayMonth = (d: string) => F.dayMonth.format(at(d));
export const fullDay = (d: string) => F.full.format(at(d));
export const monthName = (m: string) => cap(F.month.format(at(`${m.slice(0, 7)}-01`)));
export const monthShort = (m: string) =>
  cap(F.monthShort.format(at(`${m.slice(0, 7)}-01`)).replace('.', ''));
export const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'] as const;

/** "hoje", "amanhã", "segunda-feira", "12/1": how a list says a day. */
export function nearDay(d: string, now: string): string {
  const n = diffDays(now, d);
  if (n === 0) return 'hoje';
  if (n === 1) return 'amanhã';
  if (n === -1) return 'ontem';
  if (n > 1 && n < 7) return `${F.week.format(at(d))}, ${shortDay(d)}`;
  return shortDay(d);
}

/** Minutes since midnight. */
export const minutesOf = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));
