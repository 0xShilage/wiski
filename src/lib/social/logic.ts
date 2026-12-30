/** The sums behind "Redes sociais" (2026-12-24). Pure and client-safe. */
import { addDays, diffDays, weekday, weekOf } from '@/lib/panel/days';
import { words } from './match';
import type { SocialDayView, SocialItemView } from './numbers';
import { NETWORKS, STAGES, type NetworkId, type StageId } from './options';
import type { SocialRecord } from './schema';

type Post = SocialRecord<'post'>;

/** The days a network told its followers, oldest first. */
export const seriesOf = (days: SocialDayView[], network: NetworkId) =>
  days
    .filter((d) => d.network === network && d.followers !== null)
    .map((d) => ({ day: d.day, followers: d.followers! }))
    .sort((a, b) => a.day.localeCompare(b.day));

export type NetworkNow = {
  network: NetworkId;
  followers: number | null;
  /** since the number closest to `days` ago */
  gained: number | null;
  /** views of the last 7 days the network has told (YouTube closes a day two or three later) */
  week: number | null;
  /** Twitch, four weeks: people watching at the same time, in average and at most */
  viewers: number | null;
  peak: number | null;
};
export function networkNow(
  days: SocialDayView[],
  network: NetworkId,
  now: string,
  period: number,
): NetworkNow {
  const mine = days.filter((d) => d.network === network && d.day <= now);
  const s = seriesOf(mine, network);
  const last = s.at(-1);
  const from = addDays(now, -period);
  const before = s.filter((d) => d.day <= from).at(-1) ?? s[0];
  const seen = mine.filter((d) => d.views !== null).sort((a, b) => a.day.localeCompare(b.day));
  const end = seen.at(-1)?.day;
  const lives = mine.filter((d) => d.viewerSamples > 0 && d.day > addDays(now, -28));
  const looks = lives.reduce((n, d) => n + d.viewerSamples, 0);
  return {
    network,
    followers: last?.followers ?? null,
    gained: !last || !before || before.day === last.day ? null : last.followers - before.followers,
    week:
      end && diffDays(end, now) <= 7
        ? seen.filter((d) => d.day > addDays(end, -7)).reduce((n, d) => n + d.views!, 0)
        : null,
    viewers: looks ? Math.round(lives.reduce((n, d) => n + d.viewerSum, 0) / looks) : null,
    peak: lives.length ? Math.max(...lives.map((d) => d.viewerPeak ?? 0)) : null,
  };
}

const sum = (all: (number | null)[]) => {
  const known = all.filter((n) => n !== null);
  return known.length ? known.reduce((a, b) => a + b, 0) : null;
};
/** All the networks together. */
export function totals(days: SocialDayView[], now: string, period: number) {
  const networks = NETWORKS.map((n) => networkNow(days, n.id, now, period));
  return {
    networks,
    followers: sum(networks.map((n) => n.followers)),
    gained: sum(networks.map((n) => n.gained)),
    week: sum(networks.map((n) => n.week)),
  };
}

/**
 * What went up, once each: the same video on two networks is one post. A post marked "Publicado"
 * by hand counts too, for a network that isn't connected.
 */
export type OutPost = { key: string; title: string; day: string; views: number | null };
export function outPosts(items: SocialItemView[], posts: Post[]): OutPost[] {
  const by = new Map<string, OutPost>();
  for (const i of items) {
    // a recorded live is a live, not a post
    if (i.format === 'live') continue;
    const key = i.postId ?? `${words(i.title).slice(0, 40) || i.id}|${i.day}`;
    const have = by.get(key);
    if (!have) by.set(key, { key, title: i.title, day: i.day, views: i.views });
    else {
      have.views = sum([have.views, i.views]);
      if (i.day < have.day) have.day = i.day;
    }
  }
  for (const p of posts) {
    if (p.data.stage === 'publicado' && p.data.day && !by.has(p.id)) {
      by.set(p.id, { key: p.id, title: p.data.title, day: p.data.day, views: null });
    }
  }
  return [...by.values()].sort((a, b) => b.day.localeCompare(a.day));
}

/** Average views by weekday (0 = Sunday), of the posts with views. */
export function byWeekday(out: OutPost[]) {
  const sums = Array.from({ length: 7 }, () => ({ n: 0, views: 0 }));
  for (const p of out) {
    if (p.views === null) continue;
    const s = sums[weekday(p.day)]!;
    s.n++;
    s.views += p.views;
  }
  return sums.map((s) => ({ posts: s.n, views: s.n ? Math.round(s.views / s.n) : null }));
}

/** Four weeks up to this one, Monday first: how many posts went out each day. */
export function rhythm(out: OutPost[], now: string) {
  const start = addDays(weekOf(now)[0]!, -21);
  const days = Array.from({ length: 28 }, (_, i) => addDays(start, i));
  const by = new Map<string, number>();
  for (const p of out) by.set(p.day, (by.get(p.day) ?? 0) + 1);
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

/** "Pôr também no meu Google Calendário": the copy isn't shown again beside the post itself. */
export const isPostCopy = (e: { title: string; day: string }, posts: Post[]) =>
  posts.some((p) => p.data.day === e.day && e.title === `Post: ${p.data.title}`);
