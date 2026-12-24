import 'server-only';
import type { SiteEvent } from '@/components/personal/LifeAgenda';
import { addMonthKey } from '@/lib/panel/days';
import { monthEvents } from '../admin/month';

/** The lives and the posts around a month, for the person's own calendar (2026-12-24). */
export async function siteEvents(month: string): Promise<SiteEvent[]> {
  const months = [-1, 0, 1, 2].map((n) => addMonthKey(month, n));
  const all = await Promise.all(
    months.map((m) => monthEvents({ year: Number(m.slice(0, 4)), month: Number(m.slice(5)) })),
  );
  const seen = new Map<string, SiteEvent>();
  for (const e of all.flat()) {
    if (e.kind !== 'live' && e.kind !== 'post') continue;
    seen.set(`${e.key}:${e.day}`, {
      key: `site:${e.key}:${e.day}`,
      title: e.title,
      day: e.day,
      start: e.time ?? null,
      end: null,
      href: e.href,
    });
  }
  return [...seen.values()];
}
