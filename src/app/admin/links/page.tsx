import type { Metadata } from 'next';
import { AdminShell } from '@/components/admin/AdminShell';
import { adminPage } from '@/components/admin/admin-page';
import { LinksPanel } from '@/components/admin/CommunityTools';
import { StatsPanel } from '@/components/admin/StreamerTools';
import { listLinks } from '@/server/links/links';
import { listStats, METRIC_LABEL } from '@/server/mediakit/stats';

export const metadata: Metadata = { title: 'Links e media kit' };

/** /admin/links — the Links page's buttons and the media kit's numbers (moderators, streamer). */
export default async function LinksAdminPage() {
  const p = await adminPage('/admin/links');
  if ('gate' in p) return p.gate;
  const [links, stats] = await Promise.all([listLinks(), listStats()]);
  return (
    <AdminShell active="links" {...p.shell}>
      <section className="wf-apart" aria-labelledby="links-h">
        <h2 id="links-h">Links</h2>
        <p>
          Os botões da página Links, na ordem em que aparecem. Só endereços https://, até 30 links.
        </p>
        <LinksPanel initial={links} />
      </section>
      <section className="wf-apart" id="media-kit" aria-labelledby="kit-h">
        <h2 id="kit-h">Media kit</h2>
        <p>Os números que as marcas veem em /media-kit. Por enquanto, você digita cada um.</p>
        <StatsPanel initial={stats} metrics={METRIC_LABEL} />
      </section>
    </AdminShell>
  );
}
