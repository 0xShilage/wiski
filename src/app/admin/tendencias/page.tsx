import type { Metadata } from 'next';
import { AdminShell } from '@/components/admin/AdminShell';
import { TrendsBoard } from '@/components/admin/TrendsBoard';
import { socialPage } from '@/components/social/social-page';
import { onSite } from '@/server/admin/trending';
import { readFeeds } from '@/server/feeds/feeds';

export const metadata: Metadata = { title: 'Análises' };

/** /admin/tendencias — films and series on the rise, Brazil and the world (2026-12-24). */
export default async function TendenciasPage() {
  const p = await socialPage('tendencias', []);
  if ('gate' in p) return p.gate;
  const feeds = await readFeeds(['netflix:BR', 'netflix:MUNDO', 'wiki:pt', 'wiki:en']);
  const titles = [feeds['netflix:BR'], feeds['netflix:MUNDO']]
    .flatMap((f) => (f.data ? [...f.data.films, ...f.data.series] : []))
    .map((r) => r.title);
  const read = [feeds['wiki:pt'], feeds['wiki:en']]
    .flatMap((f) => f.data?.items ?? [])
    .filter((i) => i.media)
    .map((i) => i.title);
  return (
    <AdminShell active="tendencias" {...p.shell}>
      <TrendsBoard prefs={p.prefs} feeds={feeds} known={await onSite([...titles, ...read])} />
    </AdminShell>
  );
}
