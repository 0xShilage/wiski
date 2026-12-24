import type { Metadata } from 'next';
import { AdminShell } from '@/components/admin/AdminShell';
import { Overview } from '@/components/social/Overview';
import { socialPage } from '@/components/social/social-page';
import { today } from '@/lib/panel/days';
import { sessionsWithEntries } from '@/server/live/schedule';
import { readNumbers } from '@/server/social/numbers';

export const metadata: Metadata = { title: 'Redes sociais' };

/** /admin/redes — the four networks at a glance (2026-12-24): read by the worker (§93). */
export default async function RedesPage() {
  const p = await socialPage('redes', ['post', 'idea']);
  if ('gate' in p) return p.gate;
  const now = new Date();
  const sessions = await sessionsWithEntries({
    from: new Date(now.getTime() - 28 * 86_400_000),
    to: now,
    statuses: ['DONE'],
    take: 30,
  });
  const lives = sessions
    .sort((a, b) => b.startsAt.getTime() - a.startsAt.getTime())
    .slice(0, 5)
    .map((s) => ({
      id: s.id,
      day: today(s.startsAt),
      title:
        [...new Set(s.entries.map((e) => e.item?.title ?? e.segment?.label ?? 'Evento'))].join(
          ', ',
        ) || 'Live sem títulos',
      minutes: s.bookedMinutes || null,
    }));
  return (
    <AdminShell active="redes" {...p.shell}>
      <Overview
        now={p.now}
        prefs={p.prefs}
        numbers={await readNumbers()}
        posts={p.records.post}
        ideas={p.records.idea.filter((i) => i.data.status !== 'usada').length}
        lives={lives}
      />
    </AdminShell>
  );
}
