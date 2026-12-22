/**
 * Words for the next live on the home page and for Programação (2026-12-22): "Hoje, 20h" and
 * "em 3 h 12 min". Pure.
 */
const TZ = 'America/Sao_Paulo';
const day = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, dateStyle: 'short' });
const clock = new Intl.DateTimeFormat('pt-BR', {
  timeZone: TZ,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});
const weekday = new Intl.DateTimeFormat('pt-BR', { timeZone: TZ, weekday: 'long' });
const dayMonth = new Intl.DateTimeFormat('pt-BR', {
  timeZone: TZ,
  day: '2-digit',
  month: '2-digit',
});
const DAY = 86_400_000;

/** 20:00 → "20h"; 18:30 → "18h30" */
export function hourLabel(at: Date): string {
  const [h, m] = clock.format(at).split(':');
  return m === '00' ? `${Number(h)}h` : `${Number(h)}h${m}`;
}

const capital = (s: string) => `${s[0]!.toUpperCase()}${s.slice(1)}`;

/** "Sexta, 25/12" */
export function dateLabel(at: Date): string {
  return `${capital(weekday.format(at).replace(/-feira$/, ''))}, ${dayMonth.format(at)}`;
}

/** "Hoje", "Amanhã", else "Sexta, 25/12" (São Paulo days). */
export function dayLabel(at: Date, now: Date): string {
  const d = day.format(at);
  if (d === day.format(now)) return 'Hoje';
  if (d === day.format(new Date(now.getTime() + DAY))) return 'Amanhã';
  return dateLabel(at);
}

/** "Hoje, 20h", "Amanhã, 18h30", else "Sexta, 25/12, 20h". */
export function liveHeading(at: Date, now: Date): string {
  return `${dayLabel(at, now)}, ${hourLabel(at)}`;
}

/** The sentence under it. From a day away it counts days, so it doesn't tick needlessly. */
export function startsIn(at: Date, now: Date): string {
  const minutes = Math.floor((at.getTime() - now.getTime()) / 60_000);
  if (minutes < 1) return 'A live começa a qualquer momento.';
  const h = Math.floor(minutes / 60);
  const d = Math.floor(h / 24);
  if (d >= 1) return `A live começa em ${d} ${d === 1 ? 'dia' : 'dias'}.`;
  const m = minutes % 60;
  const parts = [h ? `${h} h` : '', m ? `${m} min` : ''].filter(Boolean);
  return `A live começa em ${parts.join(' ')}.`;
}
