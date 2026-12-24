/** The sums behind "Redes sociais" (2026-12-24). Pure and client-safe. */
import { addDays, diffDays, weekday, weekOf } from '@/lib/panel/days';
import { NETWORKS, STAGES, type NetworkId, type StageId } from './options';
import type { SocialRecord } from './schema';

type Metric = SocialRecord<'metric'>;
type Post = SocialRecord<'post'>;

/** Typed numbers of one network, oldest first; the last one typed wins on a day. */
export function seriesOf(metrics: Metric[], network: NetworkId) {
  const by = new Map<string, Metric>();
  for (const m of metrics) if (m.data.network === network) by.set(m.data.day, m);
  return [...by.values()].sort((a, b) => a.data.day.localeCompare(b.data.day));
}

export type NetworkNow = {
  network: NetworkId;
  followers: number | null;
  /** since the number typed closest to `days` ago */
  gained: number | null;
  views: number | null;
  day: string | null;
};
export function networkNow(metrics: Metric[], network: NetworkId, now: string, days: number) {
  const s = seriesOf(metrics, network).filter((m) => m.data.day <= now);
  const last = s.at(-1);
  if (!last) return { network, followers: null, gained: null, views: null, day: null };
  const from = addDays(now, -days);
  const before = s.filter((m) => m.data.day <= from).at(-1) ?? s[0]!;
  return {
    network,
    followers: last.data.followers,
    gained: before.id === last.id ? null : last.data.followers - before.data.followers,
    views: last.data.views,
    day: last.data.day,
  } satisfies NetworkNow;
}

/** Followers of all the networks together, and what came in. */
export function totals(metrics: Metric[], now: string, days: number) {
  const all = NETWORKS.map((n) => networkNow(metrics, n.id, now, days));
  const known = all.filter((n) => n.followers !== null);
  const gained = all.filter((n) => n.gained !== null);
  return {
    networks: all,
    followers: known.length ? known.reduce((s, n) => s + n.followers!, 0) : null,
    gained: gained.length ? gained.reduce((s, n) => s + n.gained!, 0) : null,
  };
}

export const published = (posts: Post[]) => posts.filter((p) => p.data.stage === 'publicado');

/** Average views by weekday (0 = Sunday), of the posts with a day and views. */
export function byWeekday(posts: Post[]) {
  const sums = Array.from({ length: 7 }, () => ({ n: 0, views: 0 }));
  for (const p of published(posts)) {
    if (!p.data.day || p.data.views === null) continue;
    const s = sums[weekday(p.data.day)]!;
    s.n++;
    s.views += p.data.views;
  }
  return sums.map((s) => ({ posts: s.n, views: s.n ? Math.round(s.views / s.n) : null }));
}

/** Four weeks up to this one, Monday first: how many posts went out each day. */
export function rhythm(posts: Post[], now: string) {
  const start = addDays(weekOf(now)[0]!, -21);
  const days = Array.from({ length: 28 }, (_, i) => addDays(start, i));
  const by = new Map<string, number>();
  for (const p of published(posts))
    if (p.data.day) by.set(p.data.day, (by.get(p.data.day) ?? 0) + 1);
  return days.map((day) => ({ day, posts: by.get(day) ?? 0, future: day > now }));
}

export function nextStage(id: StageId): StageId | null {
  const i = STAGES.findIndex((s) => s.id === id);
  return STAGES[i + 1]?.id ?? null;
}

/** Posts near their day that aren't ready, the closest first. */
export function late(posts: Post[], now: string, days = 5) {
  return posts
    .filter((p) => p.data.day && !['agendado', 'publicado'].includes(p.data.stage))
    .filter((p) => diffDays(now, p.data.day!) <= days)
    .sort((a, b) => a.data.day!.localeCompare(b.data.day!));
}

/** "12,4 mil", "1,2 mi" */
export function short(n: number): string {
  const f = (v: number, s: string) =>
    `${v
      .toFixed(v < 10 ? 1 : 0)
      .replace('.', ',')
      .replace(',0', '')} ${s}`;
  if (n >= 999_500) return f(n / 1_000_000, 'mi');
  if (n >= 10_000) return f(n / 1000, 'mil');
  return n.toLocaleString('pt-BR');
}
