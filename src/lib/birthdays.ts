/**
 * Birthdays (2026-12-18): day and month only, never the year. "Today" is in America/Sao_Paulo,
 * and 29 February falls on the 28th in years without it.
 */
export const MONTHS_PT = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
] as const;

const DAYS_IN_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/** A real day of a real month (29 February counts). */
export function isValidBirthday(month: number, day: number): boolean {
  return (
    Number.isInteger(month) &&
    Number.isInteger(day) &&
    month >= 1 &&
    month <= 12 &&
    day >= 1 &&
    day <= DAYS_IN_MONTH[month - 1]!
  );
}

/** "18 de dezembro" */
export function birthdayLabel(month: number, day: number): string {
  return `${day} de ${MONTHS_PT[month - 1]}`;
}

/** Today's year, month and day in São Paulo. */
export function spToday(now: Date): { year: number; month: number; day: number } {
  const [y, m, d] = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
    .format(now)
    .split('-')
    .map(Number);
  return { year: y!, month: m!, day: d! };
}

const leap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

/**
 * Days from today (São Paulo) to the next time this birthday comes around: 0 today, up to 365.
 * 29 February counts on the 28th in years without it.
 */
export function daysUntil(month: number, day: number, now: Date): number {
  const t = spToday(now);
  const at = (year: number) => {
    const d = month === 2 && day === 29 && !leap(year) ? 28 : day;
    return Date.UTC(year, month - 1, d);
  };
  const today = Date.UTC(t.year, t.month - 1, t.day);
  const thisYear = at(t.year);
  const next = thisYear >= today ? thisYear : at(t.year + 1);
  return Math.round((next - today) / 86_400_000);
}
