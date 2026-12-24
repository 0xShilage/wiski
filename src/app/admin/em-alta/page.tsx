import type { Metadata } from 'next';
import { AdminShell } from '@/components/admin/AdminShell';
import { Trending } from '@/components/social/Trending';
import { socialPage } from '@/components/social/social-page';
import { readFeeds } from '@/server/feeds/feeds';

export const metadata: Metadata = { title: 'Em alta' };

/** /admin/em-alta — what people search and read today, and the hashtags you follow (2026-12-24). */
export default async function EmAltaPage() {
  const p = await socialPage('em-alta', ['hashtag']);
  if ('gate' in p) return p.gate;
  const feeds = await readFeeds(['trends:BR', 'trends:US', 'wiki:pt', 'wiki:en']);
  return (
    <AdminShell active="em-alta" {...p.shell}>
      <Trending prefs={p.prefs} tags={p.records.hashtag} feeds={feeds} />
    </AdminShell>
  );
}
