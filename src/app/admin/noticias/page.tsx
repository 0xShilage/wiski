import type { Metadata } from 'next';
import { AdminShell } from '@/components/admin/AdminShell';
import { News } from '@/components/social/News';
import { socialPage } from '@/components/social/social-page';
import { readFeeds } from '@/server/feeds/feeds';

export const metadata: Metadata = { title: 'Notícias' };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/** /admin/noticias — murders, disappearances and mysteries for a video (2026-12-24). */
export default async function NoticiasPage({ searchParams }: Props) {
  const p = await socialPage('noticias', ['case', 'watch', 'source']);
  if ('gate' in p) return p.gate;
  const [feeds, q] = await Promise.all([readFeeds(['cases']), searchParams]);
  return (
    <AdminShell active="noticias" {...p.shell}>
      <News
        now={p.now}
        prefs={p.prefs}
        cases={p.records.case}
        watch={p.records.watch}
        off={p.records.source}
        feed={feeds.cases}
        openId={typeof q.caso === 'string' ? q.caso : null}
      />
    </AdminShell>
  );
}
